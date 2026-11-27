require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const fs = require("fs");
const path = require("path");
const OpenAI = require("openai");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "finsight-data.json");

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

function defaultData() {
  return {
    expenses: [],
    settings: { monthlyIncome: 0, currency: "INR" },
    budgets: {
      Food: 5000, Transport: 2500, Shopping: 4000, Bills: 3000,
      Entertainment: 2000, Health: 2000, Education: 2500, Other: 2000
    }
  };
}
function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) return defaultData();
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return { ...defaultData(), ...parsed };
  } catch (err) {
    console.error("Could not read data file:", err.message);
    return defaultData();
  }
}
function writeData(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temp = DATA_FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(temp, DATA_FILE);
}
let db = readData();

const categories = ["Food", "Transport", "Shopping", "Bills", "Entertainment", "Health", "Education", "Other"];
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const cleanText = value => String(value || "").trim().slice(0, 100);

app.get("/api/status", (req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.OPENAI_API_KEY), model: process.env.OPENAI_MODEL || "gpt-5.5" });
});

app.get("/api/expenses", (req, res) => {
  res.json([...db.expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt));
});

app.post("/api/expenses", (req, res) => {
  const { description, amount, category, date } = req.body || {};
  const numericAmount = Number(amount);
  if (!cleanText(description)) return res.status(400).json({ error: "Please enter a description." });
  if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 100000000) return res.status(400).json({ error: "Enter a valid amount greater than zero." });
  if (!categories.includes(category)) return res.status(400).json({ error: "Choose a valid category." });
  if (!validDate(date)) return res.status(400).json({ error: "Choose a valid date." });
  const expense = { id: require("crypto").randomUUID(), description: cleanText(description), amount: Math.round(numericAmount * 100) / 100, category, date, createdAt: Date.now() };
  db.expenses.push(expense); writeData(db);
  res.status(201).json(expense);
});

app.put("/api/expenses/:id", (req, res) => {
  const expense = db.expenses.find(x => x.id === req.params.id);
  if (!expense) return res.status(404).json({ error: "Expense not found." });
  const { description, amount, category, date } = req.body || {};
  const numericAmount = Number(amount);
  if (!cleanText(description) || !Number.isFinite(numericAmount) || numericAmount <= 0 || !categories.includes(category) || !validDate(date)) {
    return res.status(400).json({ error: "Check the description, amount, category and date." });
  }
  Object.assign(expense, { description: cleanText(description), amount: Math.round(numericAmount * 100) / 100, category, date });
  writeData(db); res.json(expense);
});

app.delete("/api/expenses/:id", (req, res) => {
  const before = db.expenses.length;
  db.expenses = db.expenses.filter(x => x.id !== req.params.id);
  if (db.expenses.length === before) return res.status(404).json({ error: "Expense not found." });
  writeData(db); res.json({ ok: true });
});

app.get("/api/settings", (req, res) => res.json(db.settings));
app.put("/api/settings", (req, res) => {
  const income = Number(req.body?.monthlyIncome);
  if (!Number.isFinite(income) || income < 0 || income > 1000000000) return res.status(400).json({ error: "Enter a valid monthly income." });
  db.settings.monthlyIncome = Math.round(income * 100) / 100;
  writeData(db); res.json(db.settings);
});

app.get("/api/budgets", (req, res) => res.json(db.budgets));
app.put("/api/budgets", (req, res) => {
  const next = {};
  for (const category of categories) {
    const value = Number(req.body?.[category]);
    if (!Number.isFinite(value) || value < 0 || value > 100000000) return res.status(400).json({ error: `Enter a valid budget for ${category}.` });
    next[category] = Math.round(value * 100) / 100;
  }
  db.budgets = next; writeData(db); res.json(db.budgets);
});

app.post("/api/analyze", async (req, res) => {
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: "AI is not configured yet. Add your OpenAI API key to the .env file and restart the server." });
  if (!Array.isArray(req.body?.expenses)) return res.status(400).json({ error: "Expense data is missing." });
  const month = String(req.body.month || "").slice(0, 7);
  const monthExpenses = db.expenses.filter(x => x.date.startsWith(month));
  const income = db.settings.monthlyIncome;
  const total = monthExpenses.reduce((s, x) => s + x.amount, 0);
  const byCategory = {};
  for (const x of monthExpenses) byCategory[x.category] = (byCategory[x.category] || 0) + x.amount;
  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-5.5",
      instructions: "You are FinSight AI, a practical and supportive personal budgeting assistant. Analyze only the supplied numbers. Do not invent transactions or facts. Give educational budgeting guidance, not professional financial, investment, tax, or legal advice. Be honest, specific, non-judgmental, and concise. Use Indian rupees (₹). Return clear headings and bullet points. Mention if the available data is too limited.",
      input: JSON.stringify({
        task: "Analyze this user's spending for the selected month. Identify the biggest spending categories, unusual patterns only if supported by the data, how spending compares with income, and give 3 realistic saving actions.",
        month, monthlyIncome: income, totalExpenses: Math.round(total * 100) / 100,
        remainingAfterExpenses: Math.round((income - total) * 100) / 100,
        categoryTotals: byCategory, transactions: monthExpenses.map(({ description, amount, category, date }) => ({ description, amount, category, date }))
      })
    });
    res.json({ analysis: response.output_text || "The AI did not return a response. Please try again." });
  } catch (err) {
    console.error("AI analysis error:", err.message);
    const message = err.status === 401 ? "The API key was rejected. Check your key in .env." :
      err.status === 404 ? "The selected AI model is not available to your API account. Change OPENAI_MODEL in .env to a model your account supports." :
      "AI analysis failed. Check your internet connection, API account and model setting, then try again.";
    res.status(502).json({ error: message });
  }
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`FinSight AI is running at http://localhost:${PORT}`));
