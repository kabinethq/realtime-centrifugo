# @kabinet/realtime-centrifugo

The `centrifugo` realtime transport for the [kabinet](https://kabinethq.com) panel (`@kabinet/vue`) or any
`@kabinet/api` app: notifications pushed by [Centrifugo](https://centrifugal.dev), through `centrifuge-js`.

## Use

In the prebuilt panel it is a runtime plugin: on Laravel, `php artisan kabinet:plugin install @kabinet/realtime-centrifugo`.
The panel loads it at start; a panel without it only polls.

In a frontend of your own, register it:

```ts
import { createKabinet } from '@kabinet/vue'
import { centrifugo } from '@kabinet/realtime-centrifugo'

createKabinet({ realtime: [centrifugo()] }).mount('#app')
```

It is used when the bootstrap's `notifications.realtime.transport` is `centrifugo`. It gets a connection token
from the bootstrap's `auth_endpoint` (again when it expires; a 401 or 403 stops the client), subscribes to the
user-limited channel `kabinet.users#{id}`, which Centrifugo lets only that user join, and refreshes the
notifications on each matching publication. Any other channel (`useChannel`) gets its subscription token from the
same endpoint, with `{ "channel": … }` in the body. Centrifugo needs user-limited channels enabled
(`channel.without_namespace.allow_user_limited_channels`).

It implements `RealtimeTransport` from `@kabinet/api` and has no Vue dependency. The package exports its
TypeScript source; the app's bundler compiles it.

## Learn more

- Realtime notifications: https://kabinethq.com/guide/frontend#realtime-notifications

## License

Not licensed yet.
