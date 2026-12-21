# Microstructure Lab

**Interactive market microstructure for the classroom.** Students set quotes against informed traders, watch prices learn a hidden value, estimate PIN, trade on a live limit order book and play the Kyle insider, all in the web browser.

[![Open the lab](https://img.shields.io/badge/Open%20the%20lab-aueb--microstructure.github.io-0a5cff?style=for-the-badge)](https://aueb-microstructure.github.io/microstructure-lab/)

**Live site:** https://aueb-microstructure.github.io/microstructure-lab/

- No installation, no account, no server: three static files.
- Works offline once loaded, or straight from a USB stick.
- Every simulation is seeded, so a whole class can face the same market and every score can be re-checked by replay.
- Built for undergraduate and MSc courses at the Athens University of Economics and Business.

---

## Contents

- [Who it is for](#who-it-is-for)
- [The labs](#the-labs)
- [A suggested teaching sequence](#a-suggested-teaching-sequence)
- [Classroom sessions](#classroom-sessions)
- [Checks against the textbook](#checks-against-the-textbook)
- [Running it yourself](#running-it-yourself)
- [How it works](#how-it-works)
- [Privacy](#privacy)
- [Sources](#sources)
- [Author and citation](#author-and-citation)

---

## Who it is for

Students who have met, or are meeting, the standard microstructure models: sequential trade models (Glosten–Milgrom, Easley–O'Hara), the probability of informed trading (PIN), Roll's spread estimator, Kyle's model, dealer inventory, and limit order books. Each lab turns one model into something the student operates: they choose the inputs, make a decision, and see the consequence.

## The labs

### 1. Glosten–Milgrom: who pays for the spread
The value is V<sub>L</sub> or V<sub>H</sub>; a share μ of traders knows which. The dealer quotes

$$\text{ask} = E[V \mid \text{buy}], \qquad \text{bid} = E[V \mid \text{sell}].$$

Students can hide the answer, enter their own bid and ask, and check them. Charts show that expected losses to informed traders are exactly offset by gains from uninformed traders, and how the spread widens with μ.

### 2. Learning: prices discover the hidden value
Nature draws the value and hides it. Each trade updates the dealer's belief δ by Bayes' rule; the quotes converge to the truth and the spread shrinks. Students step through trades, force a buy or a sell, reveal the trader types, and compare the speed of learning for several μ over 500 simulated days.

### 3. Easley–O'Hara and PIN: no news is also news
There may be no information event at all, so periods with no trade lower the belief θ that news exists. Students vary the counts of buys, sells and no-trades and see beliefs and quotes respond. The PIN part simulates trading days and estimates α, δ, μ and ε by maximum likelihood,

$$\text{PIN} = \frac{\alpha\mu}{\alpha\mu + \varepsilon_b + \varepsilon_s},$$

then compares the estimates with the true parameters across repeated samples.

### 4. Dealer lab: you are the dealer, and the news is coming
Analysts have published forecasts of a value that will be announced; only one of them is right. Informed traders each follow one analyst and trade more often the further the price is from their analyst's number. Noise traders trade for other reasons and are less price-sensitive. A competing dealer quotes too, and traders go to the better price.

The student tunes a Glosten–Milgrom or Easley–O'Hara quoting model while trading runs:
- V<sub>down</sub> and V<sub>up</sub> (and V<sub>0</sub> for Easley–O'Hara), typed in or dragged on the chart, with the prior δ;
- the assumed informed share μ, the extra half-spread c and inventory shading.

When the value is announced, profit is broken down by counterparty: noise traders, followers of the right analyst and followers of wrong analysts. **Test my settings** runs the same settings on 200 versions of the scenario and sweeps the spread. Five scenarios range from close consensus to one bold analyst.

### 5. Trading floor
A real-time market rebuilt from Hasbrouck's 7EX trading game. A crowd quotes around a hidden value; liquidity, price-sensitive and informed traders arrive at random. Students trade with market orders and with limit orders pegged inside the crowd's quote. Scenarios include trends, price pressure, a buy-1,000-shares execution task, dealer markets and informed trading. After the close the chart marks informed trades and the closing value; the trade tape can be downloaded and fed into the Roll estimator.

### 6. Order book
A continuous double auction with price–time priority, where students trade directly on the ladder:
- a size slider above the book; click a price row to bid or offer there, with a preview of what the order will do;
- a market-order row on top of the book; click your own order to cancel it;
- your place in the queue, shown for every resting order.

Tasks are free play, *earn the spread* (end flat, scored after unwinding at the close) and *buy 20 lots* (scored by implementation shortfall). Optional participants: Kyle insiders before an announcement, a market maker, value traders, a public announcement with a price jump, and news traders. After the close a breakdown shows **who made money**. A built-in experiment compares tick sizes of 1, 5 and 10 cents on spreads, depth, queue length and fill rates. The default speed is slow: a two-minute market takes 16 minutes.

### 7. Roll: reading the spread from price bounces
Trades bounce between bid and ask, so successive price changes are negatively correlated:

$$c = \sqrt{-\operatorname{Cov}(\Delta p_t, \Delta p_{t-1})}.$$

Students simulate prices, estimate c, and repeat 400 samples to see how noisy the estimator is.

### 8. Kyle: you are the insider
Each round the student learns the value v and submits an order x; noise traders add u and the market maker sets p = p<sub>0</sub> + λy from total flow y = x + u. After 10 rounds the student's profit is compared with the equilibrium strategy x = β(v − p<sub>0</sub>).

### 9. Classroom
Seeded sessions, a leaderboard, CSV export and replay-verified scores; see below.

## A suggested teaching sequence

| Week | Lab | Question for students |
| --- | --- | --- |
| 1 | Glosten–Milgrom | Why does a risk-neutral, zero-profit dealer still quote a spread? |
| 2 | Learning | How fast do prices learn, and what does μ do to that speed? |
| 3 | Easley–O'Hara & PIN | What does a quiet morning tell the dealer? Can PIN be estimated reliably? |
| 4 | Dealer lab | How should a dealer set V<sub>down</sub>, V<sub>up</sub> and μ when analysts disagree? |
| 5 | Roll + Trading floor | Can you recover the spread from your own trade tape? |
| 6 | Order book | When does a limit order beat a market order? What does the tick size change? |
| 7 | Kyle | How much should an insider trade, and why not more? |

## Classroom sessions

Every student in a session gets the same market from the same seed, so results are directly comparable.

1. The instructor opens a session (task, seed, one attempt or best attempt) on the instructor copy of the app and receives a **student key**.
2. Students open the live site, paste the key into the **Classroom** tab, enter their name and play.
3. At the end each student copies a **result code** and hands it in (for example through an eClass assignment).
4. The instructor pastes the codes back. Each one is **re-scored by replaying the student's actions** against the same seed, so a score cannot be typed in by hand.
5. The leaderboard and a CSV of all results (score, attempts, verified or not) are then available.

Session types: any trading floor market, the Kyle game, any dealer lab scenario, and the order book tasks at each tick size.

## Checks against the textbook

The models reproduce the worked examples in the course workbooks:

| Check | Inputs | Result |
| --- | --- | --- |
| Glosten–Milgrom quotes | V = 100 / 150, δ = 0.5, μ = 0.1 | bid 122.50, ask 127.50 |
| GM learning sequence | μ = 0.3, trades s s b s s s s s s s s s | spread falls from 15.00 to 0.25 |
| Easley–O'Hara quotes | V<sub>down</sub> 18, V<sub>0</sub> 25, V<sub>up</sub> 27, μ = 0.1, ε = 2/3, θ = 0.5 | bid 23.31, ask 24.00 |

The trading floor follows Hasbrouck's 7EX game, with one change: in the original workbook the informed trader's arrival was never scheduled, so informed trades never occurred. Here they do.

## Running it yourself

The app is three static files: `index.html`, `models.js` and `app.js`.

| Where | How |
| --- | --- |
| Your own computer | Download the files and double-click `index.html`. Works offline. |
| Any web server | Copy the three files into one folder. No database or server code is needed. |
| GitHub Pages (a fork) | Fork this repository, then Settings → Pages → Deploy from a branch → `main`, `/ (root)`. |

Browsers: current Chrome, Edge, Firefox and Safari. A laptop or desktop screen is best for the order book and the trading floor; the other labs work on phones.

## How it works

| File | Contents |
| --- | --- |
| `index.html` | Layout and styles for all labs |
| `models.js` | The models and simulations: GM, EO, PIN likelihood and Nelder–Mead fitting, Roll, Kyle, the trading floor engine, the order book engine and the dealer lab |
| `app.js` | User interface, SVG charts, keyboard controls and classroom features |

- Plain JavaScript, no frameworks and no build step.
- Every random draw comes from a seeded generator (mulberry32), with a separate stream for each kind of trader, so a run is fully determined by its seed and the student's actions.
- A run's actions are logged with their timing; replaying the log reproduces the run exactly, which is how classroom scores are verified.
- `models.js` also loads in Node.js, so the models can be tested outside the browser.

## Privacy

The app sends nothing anywhere. It does not use cookies, analytics or accounts. The only data kept is a short list of your recent runs and your leaderboard name, stored in your own browser. A result code contains only the session code, your chosen name and your in-game actions.

## Sources

- Glosten, L. and Milgrom, P. (1985). Bid, ask and transaction prices in a specialist market with heterogeneously informed traders. *Journal of Financial Economics* 14, 71–100.
- Easley, D. and O'Hara, M. (1987). Price, trade size, and information in securities markets. *Journal of Financial Economics* 19, 69–90.
- Easley, D. and O'Hara, M. (1992). Time and the process of security price adjustment. *Journal of Finance* 47, 577–605.
- Easley, D., Kiefer, N., O'Hara, M. and Paperman, J. (1996). Liquidity, information, and infrequently traded stocks. *Journal of Finance* 51, 1405–1436.
- Roll, R. (1984). A simple implicit measure of the effective bid-ask spread in an efficient market. *Journal of Finance* 39, 1127–1139.
- Kyle, A. (1985). Continuous auctions and insider trading. *Econometrica* 53, 1315–1335.
- Hasbrouck, J. (2007). *Empirical Market Microstructure*. Oxford University Press.

## Author and citation

George Chalamandaris, Athens University of Economics and Business.

If you use the lab in your teaching, please cite it as:

> Chalamandaris, G. (2026). *Microstructure Lab: interactive market microstructure for the classroom.* https://aueb-microstructure.github.io/microstructure-lab/

Comments and suggestions are welcome through the repository's Issues page.
