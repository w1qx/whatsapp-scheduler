# WhatsApp Message Scheduler

An automated script that reads phone numbers from an Excel file and sends WhatsApp messages randomly throughout the day using a specified API.

## Features

- ✅ Reads phone numbers from Excel file (column G)
- ✅ Automatically adds `996` prefix if missing
- ✅ Randomly selects 10-17 numbers per day
- ✅ Distributes messages randomly across 24 hours
- ✅ Minimum 20 minutes between each message
- ✅ Tracks sent numbers to avoid duplicates
- ✅ Runs continuously (suitable for 1-2+ months)
- ✅ PM2 compatible for easy management and logging

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Place Your Excel File

Copy your `ss.xlsx` file to the same folder as this script. The script will read phone numbers from **column G**.

### 3. Install PM2 Globally (if not installed)

```bash
npm install -g pm2
```

## Usage

### Start with PM2 (Recommended)

```bash
# Start the scheduler
npm run pm2:start

# View logs in real-time
npm run pm2:logs

# Check status
npm run pm2:status

# Stop the scheduler
npm run pm2:stop

# Restart the scheduler
npm run pm2:restart

# Remove from PM2
npm run pm2:delete
```

### Direct Run (for testing)

```bash
npm start
```

## Configuration

Edit the `CONFIG` object in `index.js` to customize:

```javascript
const CONFIG = {
    API_URL: 'http://167.172.24.203:5001/wp/send?cid=client_id5',
    MESSAGE: 'هذي الرسالة للتجربة نعتذر عن الازعاج',
    EXCEL_FILE: 'ss.xlsx',
    PHONE_COLUMN: 'G',
    MIN_NUMBERS_PER_DAY: 10,
    MAX_NUMBERS_PER_DAY: 17,
    MIN_INTERVAL_MINUTES: 20,
    COUNTRY_CODE: '966'
};
```

## How It Works

1. **Daily Cycle Start**: Script wakes up and reads all phone numbers from the Excel file
2. **Number Selection**: Randomly picks 10-17 numbers that haven't been messaged yet
3. **Schedule Generation**: Creates random send times distributed across 24 hours (min 20 min apart)
4. **Message Sending**: Sends messages at scheduled times via the API
5. **Progress Tracking**: Saves progress to `scheduler_state.json` to survive restarts
6. **Next Day**: Waits until midnight, then repeats the cycle
7. **Cycle Reset**: When all numbers are processed, resets and starts over

## Files

- `index.js` - Main scheduler script
- `ecosystem.config.js` - PM2 configuration
- `ss.xlsx` - Your Excel file with phone numbers (you provide this)
- `scheduler_state.json` - Auto-generated state file (tracks progress)

## Logs

When running with PM2, logs are stored in:
- `./logs/combined.log` - All logs
- `./logs/out.log` - Standard output
- `./logs/error.log` - Errors only

View logs anytime with:
```bash
pm2 logs whatsapp-scheduler
```

## Deployment to Server

1. Upload the entire `whatsapp-scheduler` folder to your server
2. Place your `ss.xlsx` file in the folder
3. Update the `cwd` path in `ecosystem.config.js` to match your server path
4. Run:
   ```bash
   cd /path/to/whatsapp-scheduler
   npm install
   npm run pm2:start
   pm2 save        # Save PM2 process list
   pm2 startup     # Setup PM2 to start on boot
   ```

## Stopping the Script

```bash
pm2 stop whatsapp-scheduler
# or
npm run pm2:stop
```

## License

ISC
