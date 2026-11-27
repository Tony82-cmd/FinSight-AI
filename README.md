# FinSight AI — Intelligent Expense Analyzer

A full-stack personal expense tracking and AI budgeting project. It uses HTML, CSS and JavaScript for the frontend, Node.js/Express for the backend, and the OpenAI API for AI-powered analysis.

## Features

- Add, edit and delete expenses
- Categorize expenses and choose transaction dates
- Monthly income setting and remaining-balance calculation
- Monthly dashboard with category breakdown and daily spending trend
- Category budgets with overspending indicators
- Search and filter transactions
- Export selected-month transactions as CSV
- AI-generated spending review and practical saving suggestions
- Data saved locally on the computer in `data/finsight-data.json`
- Responsive layout for desktop, tablet and mobile

## Requirements

- Node.js 18 or newer
- Internet connection for installing dependencies, loading chart/fonts, and using AI
- Your own OpenAI API key for AI analysis

## Run on Windows

1. Extract the ZIP folder.
2. Install Node.js from https://nodejs.org/ if it is not already installed.
3. Open the extracted `FinSight_AI` folder in Visual Studio Code.
4. In VS Code, choose **Terminal → New Terminal**.
5. Run:

   ```bash
   npm install
   ```

6. Make a copy of `.env.example` and name the copy `.env`.
7. Open `.env` and add your API key after `OPENAI_API_KEY=`. Keep the key private.
8. Run:

   ```bash
   npm start
   ```

9. Open http://localhost:3000 in your browser.

Keep the terminal window running while you use the website. Press `Ctrl + C` in the terminal to stop the server.

## AI setup

- Create/manage an API key from https://platform.openai.com/api-keys
- API usage may require billing or available API credits; ChatGPT subscriptions and API billing are separate.
- The default model is `gpt-5.5`. If your API account does not have access to that model, change `OPENAI_MODEL` in `.env` to a model available to your API account, then restart the server.
- The API key is read only by the backend and is never sent to the browser.
- If the key is missing, expense tracking and dashboard features still work; only AI analysis is unavailable.

## Data and privacy

Your transactions are stored in a local JSON file on the computer running the server. They are not stored in a hosted cloud database. When you request an AI report, the current month's expense descriptions, categories, dates, amounts and monthly income are sent to the OpenAI API for processing. Do not enter highly sensitive personal information.

This starter project is intended for local demonstration and college project use. It does not include user accounts, cloud sync, production-grade multi-user security, or encrypted local storage. Do not expose the local server publicly without adding appropriate authentication and security controls.

## Troubleshooting

- `npm is not recognized`: reinstall Node.js, then close and reopen VS Code.
- Port already in use: change `PORT=3000` to `PORT=3001` in `.env`, restart, and open http://localhost:3001.
- AI says key missing: check that `.env` is in the same folder as `server.js`, the key has no surrounding quotes/spaces, and restart the server.
- AI model unavailable: change `OPENAI_MODEL` to a model your API account can use.
