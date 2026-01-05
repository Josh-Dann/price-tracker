require('dotenv').config(); // Load the passwords from .env file
const axios = require('axios');
const cheerio = require('cheerio');
const nodemailer = require('nodemailer'); // import the email library
const cron = require('node-cron'); // import the scheduler


// The Shopping List
const PRODUCTS = [
    {
        name: 'Qidi Tech Q1 Pro 3D Printer',
        url: 'https://us.qidi3d.com/products/q1-pro-3d-printer',
        targetPrice: 260,
        lastNotified: null
    },
    {
        name: "Overture PETG-CF (Amazon)", 
        url: "https://tinyurl.com/2s4hy23h",
        targetPrice: 20,
        lastNotified: null

    }
];

// Email Setup
// this 'transporter' is like the postman
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Helper function to send the actual email
async function sendNotification(product, price) {
    try {
        await transporter.sendMail({
            from: '"Price Tracker" <' + process.env.EMAIL_USER + '>',
            to: process.env.EMAIL_USER, // sending to self
            subject: `Price Drop Alert: ${product.name} is now $${price}!`,
            text: `Good news! The price of ${product.name} has dropped to $${price}. Check it out here: ${product.url}`
        });
        console.log(`📧 Notification sent for ${product.name}`);
    } catch (error) {
        console.error(`Error sending email for ${product.name}:`, error.message);
    }

}

// Function to check the price of a product
async function checkPrice(product) {
    try {
        const config = {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3'
            }   
        };
    } catch (error) {
        console.error(`Error in configuration for ${product.name}:`, error.message);
    }
    try {
        const { data } = await axios.get(product.url);
        const $ = cheerio.load(data);
        
        // Find the price
        let rawPrice = $('.sale-price, .price-item--sale, .a-price-whole, .price-item-regular, .a-price, .a-offscreen').first().text().trim();
        const priceString = rawPrice.replace(/[^0-9.]/g, '');
        const currentPrice = parseFloat(priceString);

        if (!currentPrice) {
            console.log(`❌ ${product.name} : Could not find price on the page.`);
            return;
        }

        if (currentPrice < product.targetPrice) {
            // Get today's date as a string
            const today = new Date().toDateString();

            // Check if we have already notified today
            if (product.lastNotified !== today) {
                console.log(`✅ ${product.name} is now $${currentPrice}, which is below your target price of $${product.targetPrice}!`);
            
                await sendNotification(product, currentPrice);

                // Update last notified date
                product.lastNotified = today;
            } else {
                console.log(`ℹ️ ${product.name} is still below target price, but notification already sent today.`);
            }   

        } else {
            console.log(`ℹ️ ${product.name} is currently $${currentPrice}.`);
        }

    } catch (error) {
        console.error(`Error fetching price for ${product.name}:`, error.message);
    }

}

// MAIN LOOP
async function runTracker() {
    console.log("🔍 Starting Price Check...");

    for (const product of PRODUCTS) {
        await checkPrice(product);
    }

    console.log("🔍 Price Check Complete.");
}

// The Schedule
// The asterisks represent: Minute | Hour | Day of Month | Month | Day of Week
// "0 * * * *" means "Run at minute 0 of every hour"
console.log("⏰ Scheduler Start... Script will run every hour.");

cron.schedule('0 * * * *', () => {
    runTracker();
});

//Run immediately on start
runTracker();
