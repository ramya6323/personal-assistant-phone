# Personal assistant, phone version

My day and my money on my phone: today's plan, any number of jobs and shifts, appointments, budget, bills and credit card payoff. It installs on
iPhone and Android from a link, works offline, and shares its data with my
[laptop app](https://github.com/Ramya6323/personal-assistant) (Python and Streamlit).

**Built with:** JavaScript, HTML, CSS, Supabase (PostgreSQL). No framework and no build step.

| Today | Schedule | Spending | Cards |
|---|---|---|---|
| ![Today](screenshots/today.png) | ![Schedule](screenshots/schedule.png) | ![Budget](screenshots/budget.png) | ![Debt](screenshots/debt.png) |

Without signing in, the app shows made-up sample data.

## Put it on your phone

- **iPhone:** open the link in Safari, tap Share, then Add to Home Screen, and keep "Open as Web App" on.
- **Android:** open the link in Chrome, tap the ⋮ menu, then Add to Home screen, then Install.

## Finding things

- **Today:** what's on now, water, steps, checklist, and the week's bills and paydays.
- **Schedule:** Week, Jobs and Appointments. Tap a day to change it, or set a whole week's hours at once.
- **+ button:** add an expense, paycheque, card payment, bill, appointment, job or this week's hours from any page.
- **Money:** Spending, Bills (tick when paid), Pay and Cards.
- **Settings:** each line opens a small form. The time zone follows the phone unless you pick one.

## Daily steps

A web app can't read Apple Health, so an iPhone Shortcut reads today's step count and sends it to one small
database function (`supabase/steps.sql`). It needs a secret key made by the app, and can only add steps. The
steps card on Today shows how to set it up, and steps can be typed in too.

## How it's built

```
index.html, styles.css    the page and its look (light and dark)
js/app.js                 the starting point: draws the current page, handles taps
js/views/                 one file per page
js/jobs.js                every job in one simple shape, and changes to one day
js/planner.js             builds each day's plan
js/money.js               paydays, bills and the card payoff simulation
js/views/add.js           the + button: everything that can be added, in one place
js/store.js               saves on the phone first, then syncs
js/cloud.js               sign-in, and sending and fetching changed rows
sw.js                     keeps a copy of the app's files so it opens offline
supabase/setup.sql        the database table and its privacy rules
supabase/steps.sql        lets the iPhone Shortcut add steps
tests/                    run with: npm test
```

- **Same rules as the laptop app.** The planner and money code is a port of my Python version, checked against
  it on 2,800 generated days and 500 generated payoff plans (totals agree within 3 cents, from rounding).
- **Offline first.** Every change is saved on the phone, marked as pending, and sent when there's a connection.
- **Private by design.** Row level security means the database itself only returns rows belonging to the
  signed-in user. The key in `js/config.js` is Supabase's public one, and gives no access without a login.
