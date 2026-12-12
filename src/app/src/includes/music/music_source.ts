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

export type MusicSourceId = 'youtube' | 'soundcloud';

export type ResolvedMusicTrack = {
    title: string;
    source: MusicSourceId;
    url: string;
    durationSeconds: number;
};

export abstract class MusicSource
{
    abstract readonly id: MusicSourceId;
    protected abstract readonly hostnames: readonly string[];
    abstract searchQuery(query: string): string;

    matchesUrl(url: URL): boolean
    {
        return this.hostnames.includes(url.hostname.toLowerCase());
    }

    supportsPlaylistUrl(_url: URL): boolean
    {
        return false;
    }

    isPlaylistUrlUnsupported(_url: URL): boolean
    {
        return false;
    }

    supportsUrl(url: URL): boolean
    {
        return this.matchesUrl(url);
    }

    normalizeTrackUrl(url: URL): string | null
    {
        return this.supportsUrl(url) ? url.toString() : null;
    }
}
