require('dotenv').config();
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const axios = require('axios');
const cheerio = require('cheerio');
const nodemailer = require('nodemailer');
const cron = require('node-cron');

const app = express();
const PORT =3000;

// DATABASE SETUP
// This creates a file names 'tracker.db' automatically if it doesn't exist
const db = new sqlite3.Database('./tracker.db', (err) => {
    if (err) console.error('Error opening database:', err.message);
    console.log('Connected to the tracker database.');
});

// Creat the table to store requests
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        email TEXT,
        url TEXT,
        target_price REAL,
        last_notified TEXT
    )`, (err) => {
        if (err) {
            console.error('Error creating table:', err.message);
    }   else {
            console.log('Requests table ready.');
            // Run tracker only after DB and table are set up
            runTracker();
        }
    });
});

// WEB SERVER SETUP
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public')); // this serves as index.html file

// Route: Handle the form submission
app.post('/submit', (req, res) => {
    const { userName, userEmail, productURL, targetPrice } = req.body;

    const sql = `INSERT INTO requests (name, email, url, target_price, last_notified) VALUES (?, ?, ?, ?, ?)`;

    db.run(sql, [userName, userEmail, productURL, targetPrice, ''], function(err) {
        if (err) {
            console.error('Error inserting data:', err.message);
            res.status(500).send("Error saving data");
        } else {
            console.log(`New Request from ${userName} added.`);
            res.send(`
                <div style="font-family: sans-serif; text-align: center; margin-top: 50px;">
                    <h1>Tracking Started!</h1>
                    <p>Thanks ${userName}! We will email <b>${userEmail}</b> when the price drops below <b>$${targetPrice}</b>.</p>
                    <a href="/">Add another item</a>
                </div>
            `);
        };
    });
});


// EMAIL SETUP
const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

async function sendNotification(request, currentPrice) {
    try {
        await transport.sendMail({
            from: '"Lab Price Tracker" <' + process.env.EMAIL_USER + '>',
            to: request.email,
            subject: `Price Drop Alert: ${request.name} is now $${currentPrice}!`,
            text: `Hey ${request.name},\n\nGood news! The price of the item you are tracking has dropped to $${currentPrice}.\nCheck it out here: ${request.url}\n\nBest,\nLab Price Tracker`
        });
        console.log(`Email sent to ${request.email} for ${request.name}`);
    } catch (error) {
        console.error(`Error sending email to ${request.email} for ${request.name}:`, error.message);
    }
}

// SCRAPER LOGIC
async function checkPrice(request) {
    // This header makes the request look like it's coming from a real browser
    const config = {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3'
        }   
    };

    try {
        const { data } = await axios.get(request.url, config);
        const $ = cheerio.load(data);

        // Find Price
        let rawPrice = $('.a-offscreen, .sale-price, .price-item--sale, .a-price-whole, .price-item-regular, .a-price, .price')
            .first().text().trim().split(/\s+/)[0];
        const priceMatch = rawPrice.match(/[\d,]+\.\d{2}/);

        if (!priceMatch) {
            console.log(`Price format not recognized for ${request.name}`);
            return;
        }

        const currentPrice = parseFloat(priceMatch[0].replace(/,/g, ''));

        if (!currentPrice) {
            console.log(`Could not find price for ${request.name}`);
            return;
        }

        // Logic: Is price below target?
        if (currentPrice < request.target_price) {
            const today = new Date().toDateString();

            //Logic: Have we notified today?
            if (request.last_notified !== today) {
                console.log(`Price drop detected for ${request.name}: $${currentPrice} (target: $${request.target_price})`);

                await sendNotification(request, currentPrice);

                // Update last_notified date
                db.run(`UPDATE requests SET last_notified = ? WHERE id = ?`, [today, request.id], (err) => {
                    if (err) {
                        console.error(`Error updating last_notified for ${request.name}:`, err.message);
                    }
                });
            }

        } else {
            console.log(`No price drop for ${request.name}. Current price: $${currentPrice}`);
        }
        
    } catch (error) {
        console.error(`Error checking URL ${request.name}:`, error.message);
    }
}

async function runTracker() {
    console.log("Starting price check...");

    db.all("SELECT * FROM requests", [], async (err, rows) => {
        if (err) {
            console.error('Error fetching requests:', err.message);
            return;
        }
        // Loop through each request
        for (const row of rows) {
            await checkPrice(row);
        }
    });
}

// Start Server

// Schedule the tracker to run at minute 0 of every hour
cron.schedule('0 * * * *', () => {
    runTracker();
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});

