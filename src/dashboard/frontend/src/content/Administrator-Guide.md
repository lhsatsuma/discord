# Administrator Guide

This guide explains how server administrators can configure DBIKE BOT from GuildDesk.

## Sign in and choose a server

1. Open GuildDesk and choose **Continue with Discord**.
2. Authorize GuildDesk with your Discord account.
3. Choose a server from **My servers**. It appears only when the bot is installed and Discord confirms your account has **Manage Server** or **Administrator** permission.
4. Open a settings group, make your changes, and select **Save changes**.

GuildDesk checks your Discord permissions before loading and saving server settings. A confirmation appears after a save. Changes are stored for the selected server and the bot's settings cache is cleared.

## Server settings

- **Bot language:** choose English (United States) or Portuguese (Brazil) for bot messages in the server.
- **Auto moderation:** choose the punishment, message cleanup period, and timeout duration.
- **Meme settings:** configure Reddit selection odds and subreddit sources. Separate subreddit names with commas or new lines. Reddit credentials are managed by the system owner.
- **Channel Rules:** choose channels for administrator reports, autoban rules, and birthday announcements.
- **Voice updates:** enable or disable messages when members join or leave voice channels.
- **Welcome message:** enable the greeting, select its destination channel, and edit its text. Use `[@user]` to mention the new member.
- **Trivia:** choose the categories used by the server.
- **Twitch live alerts:** add Twitch channel links, select a Discord destination, customize the announcement, and optionally choose a role to mention.
- **Community Court:** choose the channel for cases, trials, and reports and set the voting period from 1 to 168 hours. Cases are posted publicly when opened; arguments and responses update the same post. Voting starts after both sides participate. Reports are posted in that channel, so people with access to it can see them.
- **Music:** enable or disable music commands and choose YouTube and/or SoundCloud as sources. Disabling blocks new commands but does not stop current playback.

## Shared game library

Open **Games → Categories** or **Games → Trivia Questions** to browse the shared game library. The library is shared across servers. Administrators can submit categories and questions from these pages; submissions become available after a system superadmin reviews and approves them. A category can be used for questions while it is pending approval, but approval is required before it becomes available to games.

Trivia questions can be submitted individually or imported from JSON using the format shown on the submission page. The import accepts up to 200 questions at a time. Questions include a category, difficulty, prompt, answer alternatives, and an optional explanation.

## Troubleshooting

If a server is missing, check that DBIKE BOT is installed there and that your Discord account has **Manage Server** or **Administrator** permission. If a category or question is still pending, contact the system superadmin for review. If sign-in or saving fails, contact the system owner with the approximate time so they can check the dashboard logs.
