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

### Place a bet

- Choose **100**, **250**, or **500** points with `/blackjack play`.
- You need enough points to cover the bet. It is deducted before the hand starts.

### Play a hand

- Select **Hit** to draw a card or **Stand** to keep your hand.
- The dealer stands on hard 17 and hits soft 17.
- Try to get closer to 21 than the dealer without going over.
- You have five minutes to finish. If the hand times out, the bet is forfeited.

### Payouts

- Regular win: returns **2x** your bet.
- Natural blackjack (21 in your first two cards): returns **2.5x** your bet.
- Push: returns your bet.
- Loss: forfeits your bet.

Point changes appear in the server's `/ranking`. Use `/blackjack help` for these instructions in Discord.
