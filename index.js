const XLSX = require('xlsx');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

// =============================================
// CONFIGURATION
// =============================================
const CONFIG = {
    // API endpoints
    API_URL: process.env.API_URL,
    TOKEN_URL: process.env.TOKEN_URL,

    // Authentication credentials
    CLIENT_ID: process.env.CLIENT_ID,
    CLIENT_SECRET: process.env.CLIENT_SECRET,

    // Message to send (Arabic)
    MESSAGE: process.env.MESSAGE,

    // Excel file name (in same folder as script)
    EXCEL_FILE: 'ss.xlsx',

    // Column containing phone numbers (G = 7th column, 0-indexed = 6)
    PHONE_COLUMN: 'G',

    // Number range to pick per day
    MIN_NUMBERS_PER_DAY: 10,
    MAX_NUMBERS_PER_DAY: 17,

    // Minimum minutes between API calls
    MIN_INTERVAL_MINUTES: 20,

    // Country code prefix
    COUNTRY_CODE: '966',

    // State file to track progress
    STATE_FILE: 'scheduler_state.json'
};

// =============================================
// UTILITY FUNCTIONS
// =============================================

function log(message, type = 'INFO') {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] [${type}] ${message}`);
}

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

// =============================================
// STATE MANAGEMENT
// =============================================

function loadState() {
    const statePath = path.join(__dirname, CONFIG.STATE_FILE);
    try {
        if (fs.existsSync(statePath)) {
            const data = fs.readFileSync(statePath, 'utf8');
            return JSON.parse(data);
        }
    } catch (err) {
        log(`Error loading state: ${err.message}`, 'ERROR');
    }
    return { sentNumbers: [], lastRunDate: null };
}

function saveState(state) {
    const statePath = path.join(__dirname, CONFIG.STATE_FILE);
    try {
        fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
        log('State saved successfully');
    } catch (err) {
        log(`Error saving state: ${err.message}`, 'ERROR');
    }
}

// =============================================
// PHONE NUMBER PROCESSING
// =============================================

function readPhoneNumbers() {
    const excelPath = path.join(__dirname, CONFIG.EXCEL_FILE);

    if (!fs.existsSync(excelPath)) {
        log(`Excel file not found: ${excelPath}`, 'ERROR');
        return [];
    }

    try {
        const workbook = XLSX.readFile(excelPath);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];

        // Convert to JSON with header
        const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

        const phones = [];
        const columnIndex = CONFIG.PHONE_COLUMN.charCodeAt(0) - 'A'.charCodeAt(0);

        // Skip header row (index 0), start from 1
        for (let i = 1; i < data.length; i++) {
            const row = data[i];
            if (row && row[columnIndex]) {
                let phone = String(row[columnIndex]).trim();

                // Remove any non-digit characters
                phone = phone.replace(/\D/g, '');

                if (phone) {
                    // Ensure phone starts with 966
                    if (!phone.startsWith(CONFIG.COUNTRY_CODE)) {
                        // If starts with 0, remove it and add 966
                        if (phone.startsWith('0')) {
                            phone = CONFIG.COUNTRY_CODE + phone.substring(1);
                        } else {
                            phone = CONFIG.COUNTRY_CODE + phone;
                        }
                    }
                    phones.push(phone);
                }
            }
        }

        log(`Read ${phones.length} phone numbers from Excel file`);
        return phones;

    } catch (err) {
        log(`Error reading Excel file: ${err.message}`, 'ERROR');
        return [];
    }
}

function formatPhoneNumber(phone) {
    // Ensure it starts with 966
    phone = String(phone).replace(/\D/g, '');

    if (!phone.startsWith(CONFIG.COUNTRY_CODE)) {
        if (phone.startsWith('0')) {
            phone = CONFIG.COUNTRY_CODE + phone.substring(1);
        } else {
            phone = CONFIG.COUNTRY_CODE + phone;
        }
    }

    return phone;
}

// =============================================
// API SENDING
// =============================================

async function getToken() {
    try {
        log('Requesting authorization token...');

        const tokenBody = {
            clientId: CONFIG.CLIENT_ID,
            clientSecret: CONFIG.CLIENT_SECRET
        };



        const response = await axios.post(CONFIG.TOKEN_URL, tokenBody, {
            headers: {
                'Content-Type': 'application/json'
            },
            timeout: 30000
        });

        log(`Token Response Status: ${response.status}`, 'SUCCESS');
        log(`Token Response Body: ${JSON.stringify(response.data)}`, 'SUCCESS');

        // Extract token from response (adjust based on actual response structure)
        const token = response.data.token || response.data.access_token || response.data;
        return { success: true, token };

    } catch (err) {
        const errorMsg = err.response?.data?.message || err.message;
        const errorBody = err.response?.data ? JSON.stringify(err.response.data) : 'No response body';
        log(`Failed to get token: ${errorMsg}`, 'ERROR');
        log(`Token Error Response: ${errorBody}`, 'ERROR');
        return { success: false, error: errorMsg };
    }
}

async function sendMessage(phone) {
    const formattedPhone = formatPhoneNumber(phone);

    // Step 1: Get authorization token before sending
    log('Step 1: Getting authorization token...');
    const tokenResult = await getToken();

    if (!tokenResult.success) {
        log(`Cannot send message - token retrieval failed`, 'ERROR');
        return { success: false, phone: formattedPhone, error: 'Token retrieval failed' };
    }

    log(`Token obtained successfully`, 'SUCCESS');

    // Step 2: Send the message
    log('Step 2: Sending message...');

    // Build the request body
    const requestBody = {
        phone: formattedPhone,
        message: CONFIG.MESSAGE
    };

    try {
        log(`Sending message to: ${formattedPhone}`);
        log(`Request Body: ${JSON.stringify(requestBody)}`);

        const response = await axios.post(CONFIG.API_URL, requestBody, {
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${tokenResult.token}`
            },
            timeout: 500000 // 500 second timeout (API can take 120-400s)
        });

        // Log the full API response
        log(`API Response Status: ${response.status}`, 'SUCCESS');
        log(`API Response Body: ${JSON.stringify(response.data)}`, 'SUCCESS');

        return { success: true, phone: formattedPhone, response: response.data };

    } catch (err) {
        const errorMsg = err.response?.data?.message || err.message;
        const errorBody = err.response?.data ? JSON.stringify(err.response.data) : 'No response body';
        log(`Failed to send message to ${formattedPhone}: ${errorMsg}`, 'ERROR');
        log(`Error Response Body: ${errorBody}`, 'ERROR');
        return { success: false, phone: formattedPhone, error: errorMsg, errorBody };
    }
}

// =============================================
// SCHEDULING LOGIC
// =============================================

function generateRandomSchedule(count) {
    // Generate TRULY random times across 24 hours with minimum 20-min gaps

    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const minIntervalMs = CONFIG.MIN_INTERVAL_MINUTES * 60 * 1000;

    // Calculate total time needed for minimum gaps
    const minTotalTime = count * minIntervalMs;

    // Available random time to distribute
    const availableRandomTime = dayMs - minTotalTime;

    if (availableRandomTime <= 0) {
        // Not enough time for random distribution, use minimum intervals
        log('Warning: Too many messages for truly random scheduling, using minimum intervals', 'WARNING');
        const delays = [];
        for (let i = 0; i < count; i++) {
            delays.push(i * minIntervalMs);
        }
        return delays.map(delay => new Date(nowMs + delay));
    }

    // Generate random "extra" delays for each message
    // This creates truly random spacing on top of the minimum gaps
    const randomDelays = [];
    for (let i = 0; i < count; i++) {
        // Each message gets a random chunk of the available time
        randomDelays.push(Math.random() * (availableRandomTime / count) * 2);
    }

    // Build final schedule with minimum gap + random extra time
    const delays = [];
    let currentTime = randomInt(0, 30 * 60 * 1000); // Random start within first 30 mins

    for (let i = 0; i < count; i++) {
        delays.push(currentTime);

        // Add minimum gap + random extra time for next message
        const randomExtra = randomInt(
            minIntervalMs,  // Minimum gap
            Math.floor(availableRandomTime / count) + minIntervalMs  // Maximum possible gap
        );
        currentTime += randomExtra;
    }

    // Ensure all delays fit within 24 hours
    const maxDelay = delays[delays.length - 1];
    if (maxDelay > dayMs) {
        // Scale down all delays to fit within 24 hours
        const scaleFactor = (dayMs - 60000) / maxDelay; // Leave 1 min buffer
        for (let i = 0; i < delays.length; i++) {
            delays[i] = Math.floor(delays[i] * scaleFactor);
        }
    }

    // Log the gaps for visibility
    log('Time gaps between messages:');
    for (let i = 1; i < delays.length; i++) {
        const gapMinutes = Math.floor((delays[i] - delays[i - 1]) / 60000);
        log(`  Gap ${i}: ${gapMinutes} minutes`);
    }

    return delays.map(delay => new Date(nowMs + delay));
}

function getTimeUntil(targetDate) {
    const diff = targetDate.getTime() - Date.now();
    return Math.max(0, diff);
}

function formatTimeRemaining(ms) {
    const hours = Math.floor(ms / (60 * 60 * 1000));
    const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000));
    const seconds = Math.floor((ms % (60 * 1000)) / 1000);
    return `${hours}h ${minutes}m ${seconds}s`;
}

// =============================================
// MAIN DAILY CYCLE
// =============================================

async function runDailyCycle() {
    log('========================================');
    log('Starting new daily cycle');
    log('========================================');

    // Load state
    const state = loadState();
    const today = new Date().toDateString();

    // Read all phone numbers
    const allPhones = readPhoneNumbers();

    if (allPhones.length === 0) {
        log('No phone numbers found in Excel file. Waiting 1 hour before retry...', 'WARNING');
        await sleep(60 * 60 * 1000);
        return { allComplete: false };
    }

    // Filter out already sent numbers
    const availablePhones = allPhones.filter(phone => !state.sentNumbers.includes(phone));

    log(`Total phones: ${allPhones.length}, Already sent: ${state.sentNumbers.length}, Available: ${availablePhones.length}`);

    if (availablePhones.length === 0) {
        log('========================================');
        log('🎉 ALL PHONE NUMBERS HAVE BEEN PROCESSED!', 'SUCCESS');
        log('========================================');
        log(`Total messages sent: ${state.sentNumbers.length}`);
        log('Script will now shut down. Goodbye!');
        return { allComplete: true };
    }

    // Determine how many to send today (random 10-17)
    const countToSend = Math.min(
        randomInt(CONFIG.MIN_NUMBERS_PER_DAY, CONFIG.MAX_NUMBERS_PER_DAY),
        availablePhones.length
    );

    log(`Will send to ${countToSend} numbers today`);

    // Shuffle and pick phones for today
    const shuffledPhones = shuffleArray(availablePhones);
    const todaysPhones = shuffledPhones.slice(0, countToSend);

    log('Selected phones for today:', 'INFO');
    todaysPhones.forEach((phone, i) => log(`  ${i + 1}. ${phone}`));

    // Generate random schedule across 24 hours
    const schedule = generateRandomSchedule(countToSend);

    log('Scheduled times:', 'INFO');
    schedule.forEach((time, i) => {
        log(`  ${i + 1}. ${todaysPhones[i]} at ${time.toLocaleTimeString()}`);
    });

    // Execute scheduled sends
    for (let i = 0; i < todaysPhones.length; i++) {
        const phone = todaysPhones[i];
        const scheduledTime = schedule[i];
        const waitTime = getTimeUntil(scheduledTime);

        if (waitTime > 0) {
            log(`Waiting ${formatTimeRemaining(waitTime)} until next send (${scheduledTime.toLocaleTimeString()})`);
            await sleep(waitTime);
        }

        // Send message
        const result = await sendMessage(phone);

        if (result.success) {
            state.sentNumbers.push(phone);
            state.lastRunDate = today;
            saveState(state);
        }

        log(`Progress: ${i + 1}/${todaysPhones.length} completed for today`);

        // Check if all numbers are now complete
        const remainingAfterThis = allPhones.filter(p => !state.sentNumbers.includes(p)).length;
        if (remainingAfterThis === 0) {
            log('========================================');
            log('🎉 ALL PHONE NUMBERS HAVE BEEN PROCESSED!', 'SUCCESS');
            log('========================================');
            log(`Total messages sent: ${state.sentNumbers.length}`);
            log('Script will now shut down. Goodbye!');
            return { allComplete: true };
        }
    }

    log('========================================');
    log('Daily cycle completed!');
    log('========================================');

    // Calculate time until midnight
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    const timeUntilMidnight = tomorrow.getTime() - now.getTime();

    log(`Waiting ${formatTimeRemaining(timeUntilMidnight)} until next day cycle...`);
    await sleep(timeUntilMidnight + 60000); // Wait until midnight + 1 minute

    return { allComplete: false };
}

// =============================================
// MAIN ENTRY POINT
// =============================================

async function main() {
    log('========================================');
    log('WhatsApp Message Scheduler Started');
    log('========================================');
    log(`API URL: ${CONFIG.API_URL}`);
    log(`Excel File: ${CONFIG.EXCEL_FILE}`);
    log(`Messages per day: ${CONFIG.MIN_NUMBERS_PER_DAY}-${CONFIG.MAX_NUMBERS_PER_DAY}`);
    log(`Minimum interval: ${CONFIG.MIN_INTERVAL_MINUTES} minutes`);
    log('========================================');

    // Run until all numbers are processed
    let keepRunning = true;

    while (keepRunning) {
        try {
            const result = await runDailyCycle();

            // Check if all numbers have been sent
            if (result && result.allComplete) {
                log('Scheduler completed successfully. Exiting...');
                process.exit(0);
            }
        } catch (err) {
            log(`Error in daily cycle: ${err.message}`, 'ERROR');
            log('Retrying in 6 minutes...');
            await sleep(6 * 60 * 1000);
        }
    }
}

// Handle graceful shutdown
process.on('SIGTERM', () => {
    log('Received SIGTERM signal. Shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', () => {
    log('Received SIGINT signal. Shutting down gracefully...');
    process.exit(0);
});

// Start the scheduler
main().catch(err => {
    log(`Fatal error: ${err.message}`, 'ERROR');
    process.exit(1);
});
