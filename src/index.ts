import type { CentrifugoRealtime, RealtimeConfig, RealtimeConnection, RealtimeTransport } from '@kabinet/api'
import type { Centrifuge, UnauthorizedError } from 'centrifuge'

/**
 * The `centrifugo` transport, through centrifuge-js. The connection token comes from the bootstrap's `auth_endpoint`,
 * and so does each channel's subscription token. A user-limited channel (`kabinet.users#{id}`) needs none: Centrifugo
 * itself lets only that user in. A publication carries its event name in `event`, as Laravel's broadcasters send it.
 */
export function centrifugo(): RealtimeTransport<CentrifugoRealtime> {
  return {
    name: 'centrifugo',
    connect(config): RealtimeConnection {
      // Loaded on connect: a page with nothing to listen to never loads the client.
      const client = import('centrifuge').then(({ Centrifuge, UnauthorizedError }) => {
        const token = (channel?: string) => askToken(config, UnauthorizedError, channel)
        const centrifuge = new Centrifuge(config.url, { getToken: () => token() })
        centrifuge.connect()
        return { centrifuge, token }
      })
      const subscribers = new Map<string, number>()
      return {
        subscribe(name, subscriber) {
          let unsubscribe: (() => void) | undefined
          let stopped = false
          void client.then(({ centrifuge, token }) => {
            if (!stopped) unsubscribe = listen(centrifuge, token, subscribers, name, subscriber)
          })
          return () => {
            stopped = true
            unsubscribe?.()
          }
        },
        disconnect: () => void client.then(({ centrifuge }) => centrifuge.disconnect()),
      }
    },
  }
}

function listen(
  centrifuge: Centrifuge,
  token: (channel?: string) => Promise<string>,
  subscribers: Map<string, number>,
  name: string,
  subscriber: Parameters<RealtimeConnection['subscribe']>[1],
) {
  const subscription = centrifuge.getSubscription(name)
    ?? centrifuge.newSubscription(name, name.includes('#') ? {} : { getToken: () => token(name) })
  subscribers.set(name, (subscribers.get(name) ?? 0) + 1)
  const message = ({ data }: { data: { event?: string } }) => {
    const event = data?.event ?? ''
    if (subscriber.event === undefined || subscriber.event === event) subscriber.message(data, event)
  }
  const up = () => subscriber.live?.(true)
  const down = () => subscriber.live?.(false) // `subscribing` also comes after a dropped connection, while it resubscribes
  subscription.on('publication', message)
  subscription.on('subscribed', up)
  subscription.on('subscribing', down)
  subscription.on('unsubscribed', down)
  if (subscription.state === 'subscribed') up()
  else subscription.subscribe()
  return () => {
    subscription.removeListener('publication', message)
    subscription.removeListener('subscribed', up)
    subscription.removeListener('subscribing', down)
    subscription.removeListener('unsubscribed', down)
    const left = (subscribers.get(name) ?? 1) - 1
    left > 0 ? subscribers.set(name, left) : (subscribers.delete(name), centrifuge.removeSubscription(subscription))
  }
}

/** The connection's token, or with `channel` that channel's subscription token. Asked again whenever one expires; a
 * refusal stops the client (or the subscription) instead of retrying forever. */
async function askToken(
  config: RealtimeConfig<CentrifugoRealtime>,
  Unauthorized: typeof UnauthorizedError,
  channel?: string,
): Promise<string> {
  const response = await fetch(config.auth_endpoint, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { ...config.headers, 'content-type': 'application/json' },
    body: JSON.stringify(channel === undefined ? {} : { channel }),
  })
  if (response.status === 401 || response.status === 403) throw new Unauthorized(channel ? `no token for ${channel}` : 'no connection token for this session')
  if (!response.ok) throw new Error(`POST ${config.auth_endpoint}: ${response.status}`)
  return (await response.json()).token
}
