// TIFFIN COUNTER - VERSION 1.0

// Get saved records
let records = JSON.parse(localStorage.getItem("tiffinRecords")) || {};

// Get today's date
function getToday() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// Format date for display
function formatDate(date) {
    return new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

// Save records to LocalStorage
function saveData() {
    localStorage.setItem("tiffinRecords", JSON.stringify(records));
}

// Show today's date
function updateDate() {
    document.getElementById("todayDate").textContent =
        formatDate(getToday());
}

// Update total count
function updateTotal() {
    let total = 0;

    Object.values(records).forEach(record => {
        if (record.afternoon) total++;
        if (record.night) total++;
    });

    document.getElementById("totalCount").textContent = total;
}

// Show home page
function showHome() {
    document.getElementById("homePage").classList.remove("hidden");
    document.getElementById("counterPage").classList.add("hidden");
    document.getElementById("historyPage").classList.add("hidden");

    updateTotal();
}

// Show counter page
function showCounter() {
    document.getElementById("homePage").classList.add("hidden");
    document.getElementById("counterPage").classList.remove("hidden");
    document.getElementById("historyPage").classList.add("hidden");

    updateDate();
    loadToday();
    updateTotal();
}

// Load today's saved record
function loadToday() {
    const today = getToday();

    const record = records[today] || {
        afternoon: false,
        night: false
    };

    document.getElementById("afternoon").checked = record.afternoon;
    document.getElementById("night").checked = record.night;
}

// Save today's tiffin record
function saveTiffin() {
    const today = getToday();

    const afternoon = document.getElementById("afternoon").checked;
    const night = document.getElementById("night").checked;

    if (!afternoon && !night) {
        delete records[today];
    } else {
        records[today] = {
            afternoon: afternoon,
            night: night
        };
    }

    saveData();
    updateTotal();

    alert("Today's tiffin record saved successfully!");
}

// Clear all records
function clearRecords() {
    const confirmClear = confirm(
        "Are you sure you want to delete ALL tiffin records?"
    );

    if (confirmClear) {
        records = {};

        saveData();
        loadToday();
        updateTotal();

        alert("All records cleared!");
    }
}

// Show history
function showHistory() {
    document.getElementById("homePage").classList.add("hidden");
    document.getElementById("counterPage").classList.add("hidden");
    document.getElementById("historyPage").classList.remove("hidden");

    displayHistory();
}

// Display history records
function displayHistory() {
    const historyList = document.getElementById("historyList");

    historyList.innerHTML = "";

    const dates = Object.keys(records).sort().reverse();

    if (dates.length === 0) {
        historyList.innerHTML =
            '<p class="no-history">No tiffin records found.</p>';
        return;
    }

    dates.forEach(date => {
        const record = records[date];

        const afternoon = record.afternoon ? "✓ Received" : "✗ Not received";
        const night = record.night ? "✓ Received" : "✗ Not received";

        const item = document.createElement("div");

        item.className = "history-item";

        const heading = document.createElement("h3");
        heading.textContent = formatDate(date);

        const afternoonText = document.createElement("p");
        afternoonText.textContent = "☀️ Afternoon: " + afternoon;

        const nightText = document.createElement("p");
        nightText.textContent = "🌙 Night: " + night;

        item.append(heading, afternoonText, nightText);
        historyList.appendChild(item);
    });
}

// Initial setup
updateTotal();
updateDate();