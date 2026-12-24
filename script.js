// =====================================
// TIFFIN COUNTER
// VERSION 1.1
// =====================================

const STORAGE_KEY = "tiffinRecords";

let records = {};

// Load saved records safely
try {
    records = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
} catch (error) {
    records = {};
}


// =====================================
// DATE FUNCTIONS
// =====================================

// Get today's date in YYYY-MM-DD format
function getToday() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


// Convert date into readable format
function formatDate(date) {
    return new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}


// =====================================
// STORAGE FUNCTIONS
// =====================================

// Save all records to LocalStorage
function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}


// =====================================
// TOTAL COUNTER
// =====================================

function updateTotal() {

    let afternoonTotal = 0;
    let nightTotal = 0;

    Object.values(records).forEach(record => {

        if (record.afternoon) {
            afternoonTotal++;
        }

        if (record.night) {
            nightTotal++;
        }

    });

    const total = afternoonTotal + nightTotal;

    document.getElementById("totalCount").textContent = total;
}


// =====================================
// HOME PAGE
// =====================================

function showHome() {

    document.getElementById("homePage").classList.remove("hidden");

    document.getElementById("counterPage").classList.add("hidden");

    document.getElementById("historyPage").classList.add("hidden");

    updateTotal();
}


// =====================================
// COUNTER PAGE
// =====================================

function showCounter() {

    document.getElementById("homePage").classList.add("hidden");

    document.getElementById("counterPage").classList.remove("hidden");

    document.getElementById("historyPage").classList.add("hidden");

    const dateInput = document.getElementById("selectedDate");

    // Automatically select today's date
    dateInput.max = getToday();
    dateInput.value = getToday();

    loadSelectedDate();

    updateTotal();
}


// =====================================
// LOAD SELECTED DATE
// =====================================

function loadSelectedDate() {

    const date = document.getElementById("selectedDate").value;

    const record = records[date] || {
        afternoon: false,
        night: false
    };

    document.getElementById("afternoon").checked = record.afternoon;

    document.getElementById("night").checked = record.night;
}


// When the user changes the date
document.getElementById("selectedDate").addEventListener("change", function () {

    loadSelectedDate();

});


// =====================================
// SAVE TIFFIN RECORD
// =====================================

function saveTiffin() {

    const date = document.getElementById("selectedDate").value;

    if (!date || date > getToday()) {

        alert("Please select a valid date.");

        return;
    }

    const afternoon = document.getElementById("afternoon").checked;

    const night = document.getElementById("night").checked;


    // Delete only this date if both are unchecked
    if (!afternoon && !night) {

        delete records[date];

    } else {

        records[date] = {
            afternoon: afternoon,
            night: night
        };

    }

    saveData();

    updateTotal();

    alert("Tiffin record saved successfully!");

}


// =====================================
// CLEAR ALL RECORDS
// =====================================

function clearRecords() {

    const confirmClear = confirm(
        "Are you sure you want to delete ALL tiffin records?"
    );

    if (confirmClear) {

        records = {};

        saveData();

        loadSelectedDate();

        updateTotal();

        alert("All records cleared!");

    }

}


// =====================================
// HISTORY PAGE
// =====================================

function showHistory() {

    document.getElementById("homePage").classList.add("hidden");

    document.getElementById("counterPage").classList.add("hidden");

    document.getElementById("historyPage").classList.remove("hidden");

    displayHistory();

}


// =====================================
// DISPLAY HISTORY
// =====================================

function displayHistory() {

    const historyList = document.getElementById("historyList");

    historyList.innerHTML = "";

    // Latest date first
    const dates = Object.keys(records).sort().reverse();


    if (dates.length === 0) {

        historyList.innerHTML =
            '<p class="no-history">No tiffin records found.</p>';

        return;
    }


    dates.forEach(date => {

        const record = records[date];

        const item = document.createElement("div");

        item.className = "history-item";


        const heading = document.createElement("h3");

        heading.textContent = formatDate(date);


        const afternoonText = document.createElement("p");

        afternoonText.textContent =
            "☀️ Afternoon: " +
            (record.afternoon ? "✓ Received" : "✗ Not received");


        const nightText = document.createElement("p");

        nightText.textContent =
            "🌙 Night: " +
            (record.night ? "✓ Received" : "✗ Not received");


        item.append(
            heading,
            afternoonText,
            nightText
        );

        historyList.appendChild(item);

    });

}


// =====================================
// INITIAL SETUP
// =====================================

updateTotal();