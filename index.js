const axios = require('axios');
const cheerio = require('cheerio');


// The Shopping List
const PRODUCTS = [
    {
        name: 'Qidi Tech Q1 Pro 3D Printer',
        url: 'https://us.qidi3d.com/products/q1-pro-3d-printer',
        targetPrice: 260
    },
    {
        name: "Overture PETG-CF (Amazon)", 
        url: "https://tinyurl.com/2s4hy23h",
        targetPrice: 20

    }
];

async function checkPrice(product) {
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
            console.log(`✅ ${product.name} is now $${currentPrice}, which is below your target price of $${product.targetPrice}!`);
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

runTracker();