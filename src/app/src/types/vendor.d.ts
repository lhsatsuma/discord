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

declare module 'pidusage' {
    interface ProcessStats {
        cpu: number;
        elapsed: number;
        memory: number;
        pid: number;
        timestamp: number;
    }

    function pidusage(pids: number | number[]): Promise<Record<number, ProcessStats>>;
    export = pidusage;
}

declare module 'reddit' {
    interface RedditOptions {
        username: string;
        password: string;
        appId: string;
        appSecret: string;
        userAgent?: string;
    }

    interface RedditPost {
        data: {
            is_video: boolean;
            url: string;
            title: string;
        };
    }

    interface RedditListing {
        data: {
            children: RedditPost[];
        };
    }

    class Reddit {
        constructor(options: RedditOptions);
        get(url: string, data?: Record<string, string | number>): Promise<RedditListing>;
    }

    export = Reddit;
}
