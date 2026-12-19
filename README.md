# Tech A / Tech B

Free practice tests and study guides for the ASE Automobile (A1–A9) and Medium/Heavy Truck (T1–T7, T8R) certification tests.

**Use it here: https://coop25.github.io/tech-a-tech-b/**

- Timed mock exams that match each test's question count, time limit and content mix
- Untimed practice by content area, with the reason behind every answer
- A study guide, numbers to know and flashcards for each test
- Progress, weak areas and paused exams, saved in your browser

## Run it locally

It's a static site with no build step. Serve the folder and open the address it prints:

```
npx serve .
```

## Edit the questions

Each test is one file in `data/`. `data/catalog.json` holds the question counts, time limits and content areas. After an edit, check the files:

```
node tools/validate.js        # every test
node tools/validate.js a5 t4  # just these
```

## Sources

Question counts and time limits come from the ASE test catalog (December 2026). Content areas and weights come from the official 2026 [Automobile](https://ase.com/wp-content/uploads/ASE_Automobile_Study_Guide.pdf) and [Medium/Heavy Truck](https://ase.com/uploads/ASE_MedHeavyTruck_Study_Guide_2026.pdf) study guides.

The questions and explanations are original, and were written and cross-checked with AI. If you find a wrong one, please open an issue.

This is an independent study aid. It is not affiliated with or endorsed by ASE (the National Institute for Automotive Service Excellence). The Barlow fonts are under the SIL Open Font License (`assets/fonts/OFL.txt`).
