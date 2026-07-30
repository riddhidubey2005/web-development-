const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'database.json');

// Initialize database with default empty structures if it doesn't exist
function initDb() {
  if (!fs.existsSync(DB_PATH)) {
    const defaultData = {
      history: []
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(defaultData, null, 2), 'utf8');
  }
}

// Safely read from the database
function readDb() {
  initDb();
  try {
    const data = fs.readFileSync(DB_PATH, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading database file, returning default empty state:', error);
    return { history: [] };
  }
}

// Safely and atomically write to the database to prevent file corruption
function writeDb(data) {
  const tmpPath = DB_PATH + '.tmp';
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
    return true;
  } catch (error) {
    console.error('Error writing database file:', error);
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch (e) {
      // Ignore cleanup error
    }
    return false;
  }
}

// Save an item to the history collection
function saveHistoryItem(item) {
  const db = readDb();
  const newItem = {
    id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
    timestamp: new Date().toISOString(),
    ...item
  };
  db.history.unshift(newItem); // Store newest first
  // Limit history items to 100 to save space
  if (db.history.length > 100) {
    db.history = db.history.slice(0, 100);
  }
  writeDb(db);
  return newItem;
}

// Delete an item from history
function deleteHistoryItem(id) {
  const db = readDb();
  const index = db.history.findIndex(item => item.id === id);
  if (index !== -1) {
    db.history.splice(index, 1);
    writeDb(db);
    return true;
  }
  return false;
}

module.exports = {
  readDb,
  writeDb,
  saveHistoryItem,
  deleteHistoryItem
};
