# Sending mail to players

Letters live in `site/mail.json` and reach every player without an app release.

1. Add a letter to `mails`:
   - `id`: new and unique, e.g. `2027-04-songkran`. Never reuse or change one after sending: it records who claimed.
   - `kind`: `event` or `update`.
   - `from`, and optionally `until`: with the time zone, e.g. `2027-04-13T00:00:00+07:00`. Without `until` it stays forever.
   - `title`, `body`: both `th` and `en`, plain text; `\n` starts a new line.
   - `gifts` (optional): `[{ "type": "cash", "hours": 1 }]` pays that many hours of the shop's income. The 4-hour
     time-warp is sold for real money, so 1–2 hours is plenty.
2. Preview with `npm run dev`. Letters dated in the future show there at once, as if sent today.
3. Send with `npm run mail:send`. It checks the file, then deploys all of `site/` to Firebase Hosting.

Players see it at the next launch, on coming back after 30 minutes, or when they open the mailbox (the file is cached for
5 minutes). To take a letter back, delete it from the file and send again.

A new kind of gift needs an app release first (`Gift` in `src/core/mail.ts`, `parseGift` in `src/app/mailbox.ts`). Older
apps show "update the app to claim" and keep the gift waiting.
