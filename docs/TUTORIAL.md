# Tutorial: your first batch

This walk-through takes about ten minutes. You will add a vessel, write a recipe with a step
schedule, plan a batch, see a booking conflict, start fermenting, log readings and package the batch.
It assumes Fermentry is running (see the [README quick start](../README.md#quick-start)).

## 1. Create an account

Open <http://localhost:3000> and choose **Create a free account**. Your time zone is taken from the
browser; you can change it later in **Settings**. You land on **Vessels**.

## 2. Add a vessel

In **Add a vessel**, enter _Glass carboy_, type _Carboy / demijohn_, capacity _23_ litres, and choose
**Add vessel**. It appears under **Your vessels** as _Free now_, and as an empty row on the board.

## 3. Write a recipe

Open **Recipes → Write your first recipe**:

- Name _Farmhouse cider_, ferments _Cider_, days in the vessel _21_.
- Target FG _1.000_, temperatures _14_ to _18_ °C.
- Steps: day _0_ "Pitch the yeast", day _2_ "Add nutrient", day _14_ "Check gravity", day _21_
  "Bottle". Use **+ Add step** for each row.

Choose **Create recipe**.

## 4. Plan a batch

On the recipe, choose **Plan a batch**. Name it _Cider #1_, pick the carboy, set the volume to _19_ L
and keep today as the start date. Choose **Plan batch**. The batch page shows the schedule with real
dates, and the vessel is booked for 21 days.

## 5. See a booking conflict

Plan a second batch from the same recipe, _Cider #2_, in the same carboy starting today. Fermentry refuses: the carboy is
booked by _Cider #1_, and it tells you the first day it is free for 21 days. Choose
**Use <date> instead**, then **Plan batch**. Both batches now show on the vessel board, back to back.

## 6. Start fermenting

Open _Cider #1_ and choose **Start fermenting**, then confirm with today's date. The batch is on
day 0; the schedule counts from today, even if you started a day early or late.

## 7. Log readings

Under **Readings**, enter gravity _1.050_ and temperature _16_, and choose **Log reading**. Log a
second one with gravity _1.010_. The **Progress** panel now shows ABV (5.3%), attenuation and how far
you are toward the target, and the chart draws the curve. Readings outside 14–18 °C are highlighted
and counted in a warning.

When the last three gravity readings sit within 0.001 of each other over at least two days, the panel
says **ready to package**.

## 8. Tick off steps

Tick "Pitch the yeast" in **Schedule**. Steps that are due show on **Today**, grouped into overdue,
today and the next seven days.

## 9. Package and finish

Choose **Package** and confirm. The carboy is free from today, so you could move _Cider #2_ earlier. When
the bottles are gone, choose **Mark completed**. The timeline keeps every step.

## Where next

- [How-to guides](HOW-TO.md) for racking, extending a booking, using the API and deploying.
- [Architecture](ARCHITECTURE.md) to see how it works.
