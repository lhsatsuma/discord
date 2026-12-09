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

- `/music join [channel]` — join the selected voice channel, or your current voice channel when omitted.
- `/music play <search>` — search by title or provide a YouTube or SoundCloud link. YouTube is searched first, then SoundCloud.
- `/music queue` — show songs that are waiting to play.
- `/music skip` — skip the current song.

The bot needs permission to connect to and speak in the voice channel.
