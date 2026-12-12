<!--
Copyright (c) 2025 Luis Satsuma

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
-->

# Music

Music commands are available when a server administrator enables music and selects at least one source in the dashboard. The bot host must have `yt-dlp` and FFmpeg installed.

Tracks stream through yt-dlp and FFmpeg without being saved locally. The bot prefers an audio-only format up to 128 kbps, then falls back to the best available format with audio (extracting audio from combined formats when necessary). Playback volume is 50%.

YouTube may require sign-in verification for automated requests. A bot administrator can configure the optional `YTDLP_COOKIES_FILE` environment variable on the bot host; cookies are credentials and must be kept private.

Disabling music blocks new commands, but does not stop playback already in progress.

- `/music join [channel]` — join the selected voice channel, or your current voice channel when omitted. Each successful join starts a fresh queue and removes the previous queue and its songs.
- `/music leave` — stop playback and leave the current voice channel.
- `/music play <search>` — search by title or provide a YouTube Music or SoundCloud track or playlist link. Tracks have no duration limit. YouTube video pages (including Shorts and livestreams) are not allowed. Regular playlists add their playable songs to the queue in playlist order; YouTube Music playlist results may redirect to corresponding standard YouTube playlist entries, and generated radio/mix playlists (`RD...`) are not supported by yt-dlp. If the bot is disconnected and you are in a voice channel, it joins you automatically. When a song starts, the bot announces its title and requester in the text channel where `/music play` was used most recently. When a song finishes and the queue is empty, it announces that the queue has ended in that channel. YouTube Music is searched first, then SoundCloud.
- `/music queue` — show songs that are waiting to play, including each track's duration and requester.
- `/music skip` — skip the current song and post a public message naming the skipped song and the person who skipped it.

The bot needs permission to connect to and speak in the voice channel.
