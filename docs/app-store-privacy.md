# App Privacy answers for App Store Connect

Checked 2026-12-16 against the code, the SDK privacy manifests in the build (Google Mobile Ads 13.13.0)
and the Google, RevenueCat and Apple documentation. Review again when an SDK or the collected data changes.

- Privacy policy URL: https://rimtang-4b823.web.app/privacy
- Do you or your third-party partners collect data from this app? **Yes**

Purposes: **TPA** Third-Party Advertising, **Dev** Developer's Advertising or Marketing, **An** Analytics,
**App** App Functionality.

| Category | Data type | Purposes | Linked | Tracking | Source |
|---|---|---|---|---|---|
| Contact Info | Name | App | Yes | No | Google/Apple sign-in (optional) |
| Contact Info | Email Address | App | Yes | No | Google/Apple sign-in (optional) |
| Location | Coarse Location | TPA, Dev, An, App | Yes | No | AdMob and its consent SDK (from IP) |
| User Content | Gameplay Content | App | Yes | No | Cloud save, including the shop name |
| Identifiers | User ID | App | Yes | No | Firebase Auth uid |
| Identifiers | Device ID | TPA, Dev, An | Yes | **Yes** | AdMob (IDFA); Analytics app instance id |
| Purchases | Purchase History | An, App | Yes | No | RevenueCat, `iap_result`, `perks` in the cloud save |
| Usage Data | Product Interaction | TPA, Dev, An, App | Yes | No | AdMob, Firebase Analytics |
| Usage Data | Advertising Data | TPA, Dev, An | Yes | No | AdMob |
| Diagnostics | Crash Data | An | No | No | AdMob |
| Diagnostics | Performance Data | TPA, Dev, An, App | Yes | No | AdMob and its consent SDK |
| Diagnostics | Other Diagnostic Data | TPA, Dev, An, App | Yes | No | AdMob, Firebase, `device` in the cloud save |

## Judgement calls

- Purchase History is linked: RevenueCat alone uses an anonymous id, but the cloud save holds owned perks under
  the account, which can have an email.
- Performance Data is linked: AdMob's manifest says no, its documentation says "user-associated". The stricter
  answer is used.
- Other Diagnostic Data is linked: the cloud save stores a browser description under the account.
- Dev is selected only because AdMob's manifest declares it; the game has no marketing of its own.
- Only Device ID is marked as tracking, as AdMob's manifest declares. The app shows the ATT prompt.
- Google publishes no label answers for Analytics, and its SDK has no privacy manifest; those rows are our reading
  of Apple's definitions.
