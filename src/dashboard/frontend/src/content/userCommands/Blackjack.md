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

| Command | What it does |
|---|---|
| `/blackjack help` | Show the blackjack instructions and payouts. |
| `/blackjack play` | Play blackjack against the dealer using 100, 250, or 500 ranking points. |

Your wager is deducted before the hand starts. Choose **Hit** to draw or **Stand** to let the dealer play. The dealer hits soft 17 and stands on hard 17. A regular win returns twice your wager; a natural blackjack pays 2.5 times your wager. A push returns your wager, and a loss or a hand that times out forfeits it. You need enough points to cover the selected wager. All point changes appear in the server's `/ranking`.
