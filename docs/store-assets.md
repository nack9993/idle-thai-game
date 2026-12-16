# Store and landing page assets

Both commands start their own dev server (port 5199) and a headless Chrome, and play
the current branch's game with made-up saves from `tools/store/seeds.ts`.
The server ignores `.env.local` and Google hosts are blocked, so nothing reaches Firebase.

## App Store screenshots

```
npm run store:shots                              # every device, TH + EN
npm run store:shots -- /tmp/shots iphone-6.3     # another folder, one device
```

The default folder is `~/Documents/Rimtang App Store`; files there are overwritten.

| Folder | Pixels | App Store Connect tab |
|---|---|---|
| `iphone-6.3` | 1206 x 2622 | iPhone with Dynamic Island (medium) |
| `iphone-6.9` | 1320 x 2868 | iPhone 6.9", if shown |
| `ipad-13` | 2064 x 2752 | iPad 13" |

Headlines, colours and order are in `tools/store/shots.ts`. The tabs are opened by
position in the bottom bar, so check the farm, deco and map shots after changing it.

The listing text (description, keywords, review notes) is in [store-listing.md](store-listing.md).

## Landing page clips

```
npm run store:clips                # replaces site/img/{farm,night}.mp4 and stills
npm run store:clips -- /tmp/clips  # try it elsewhere first
```

Needs `ffmpeg` and `cwebp`.
