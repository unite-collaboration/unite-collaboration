---

title: iPhone, iPad and Mac
description: One app for all your servers and accounts.
---

The app shows the same unite as the browser. What it adds: several servers and accounts next to each other,
[recording meetings](/docs/using/meetings/#record-a-meeting), and on a Mac dictating.

On an iPhone, your face, _Today_, _Messages_, _Content_ and the search are at the bottom. Put a finger on one to see its name, and slide to
the one you want. Your face leads to your _Profile_. It has your inbox, with the number of what is new, the
settings, the trash and your account, and _Content_ everything else. In the browser of any phone it is the same. An iPad and a
Mac have the sidebar, with _Today_, _Inbox_, _Messages_ and the search as icons at the top. The settings and the trash are behind your name at the bottom. Where an iPad is held upright, it lies over the page and goes away once you have chosen.

Text follows the size you have set on the device.

:::note
The app is new and not in the App Store yet. To try it, [build it yourself](/docs/development/apps/).
:::

## Add a server

Enter the address of your server, such as `unite.example.org`, and sign in with Google. The app opens the sign-in window of
the system for that, where you may be signed in to Google already.

The server has to be up to date. If it is too old, the app says so.

## Several accounts

_Switch account_ in the menu with your name, on an iPhone under _Profile_, opens the overview of all accounts on this device, on a Mac in a window of its own.
There, you add more: on another server, or as somebody else on the same one. Before you have signed in, _Another server or account_
leads there. On a Mac, they are also in the menu _Accounts_, with
a shortcut for each. The app starts with the account you used last, and always with _Today_.

Accounts share nothing. Each has its own copy of its workspace, and no server learns which others you use.

**Removing an account** (swipe it to the left, on a Mac use the menu next to it) signs you out and deletes its copy from the device, also changes that were not sent yet, recordings and voices.

## Dictate on a Mac

Press ⌃⌥D in any app, speak, and press it again: what you said is written where the cursor is, without _um_ and _uh_. Or hold the keys while you speak. Esc throws it away.
The Mac shows at the top of the screen that it listens.

To type into other apps, unite needs the permission _Accessibility_, which the system asks for the first time. Without it, the text is in the clipboard. Choose other keys, or turn it off,
under _Settings_, _Recording_. Nothing of it leaves the Mac or is kept.

## Without a connection

The app also starts when the server cannot be reached, or takes longer than five seconds to answer: on a plane, on a train, or while
the server is being updated. Everything is there and can be changed, and what you did is sent as soon as there is a connection. A cloud with
a line through it at the top says that there is none.

For that, the app has to have been open with a connection once. Only signing in and files that are not on the device need the server.

## With the keyboard, and from outside

On a Mac and an iPad with a keyboard, the menus have what is needed most:

| Shortcut  | What it does                                      |
| --------- | ------------------------------------------------- |
| ⌘N        | A new task                                        |
| ⇧⌘N       | The same page in a window of its own, on a Mac    |
| ⇧⌘R       | Record a meeting                                  |
| ⌘F or ⌘K  | Search                                            |
| ⌘Z, ⇧⌘Z   | [Undo](/docs/using/history-and-trash/#undo), redo |
| ⌘[ and ⌘] | Back and forward                                  |
| ⌘1 to ⌘9  | One of your accounts                              |
| ⌘,        | Settings                                          |

The menu _File_ makes any kind of record, from a task to an invoice, and _Go_ leads to every page.

On a Mac, a click with ⌘ on a link opens it in a new window, too.

Hold the icon of the app on an iPhone or iPad to start with a new task, a recording or the search. In _Shortcuts_ and with Siri, there are
actions for the same.

## Links into the app

_Open in the app_ in the menu with your name takes you from the browser to the same page in the app. You can also write such
a link yourself: put `unite` in place of `https`, as in `unite://unite.example.org/tasks`. If the server is not in the app
yet, the app asks before it adds it.

Ordinary links, such as those in emails, open in the browser. Apple lets an app take them over only for addresses that were
fixed when it was built, and every unite has its own. Inside the app, a link to another of your servers opens in the account you
have there.

## Notifications

Turn them on under _Settings_, _Notifications_, for each account. A click leads to the entry in the inbox of the right account. Hold
a notification, or point at it on a Mac, to answer it or to tick it off without opening unite. The number at the icon says how much is new, in all accounts
together.
Whether they also come when the app is closed depends on [your server](/docs/self-hosting/people/#notifications).
