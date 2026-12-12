/*
 * Copyright (c) 2025 Luis Satsuma
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import {MusicSource} from '#includes/music/music_source.ts';

export default class SoundcloudMusicSource extends MusicSource
{
    readonly id = 'soundcloud';
    protected readonly hostnames = [
        'soundcloud.com',
        'www.soundcloud.com',
        'm.soundcloud.com',
        'on.soundcloud.com',
    ];

    supportsPlaylistUrl(url: URL): boolean
    {
        return url.hostname.toLowerCase() !== 'on.soundcloud.com'
            && /^\/[^/]+\/sets\/[^/]+\/?$/.test(url.pathname);
    }

    searchQuery(query: string): string
    {
        return `scsearch1:${query}`;
    }
}
