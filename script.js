/*
  OUR FRIENDS BIRTHDAY TRACKER
  - Each friend's JPEG is referenced directly in index.html.
  - Without Firebase, birthday countdown/search and local food records work.
  - To enable online admin login and shared food records, add Firebase config below
    and configure Authentication + Firestore security rules.
*/
const firebaseConfig = {
  apiKey: "AIzaSyCRFmSUaZBu1pkcwZOufFZJMih4cw04TdU",
  authDomain: "our-friends-birthdays-tracker.firebaseapp.com",
  projectId: "our-friends-birthdays-tracker",
  storageBucket: "our-friends-birthdays-tracker.firebasestorage.app",
  messagingSenderId: "392048108930",
  appId: "1:392048108930:web:03aadd06509614670edb9b"
};
const ADMIN_EMAILS = ["tirthabasak11@gmail.com", "parthobasak96@gmail.com.com", "tirthabasak07@gmail.com.com"];

const $ = id => document.getElementById(id);
const cards = [...document.querySelectorAll(".friend-card")];
const friends = cards.map(card => ({
  name: card.dataset.name,
  dob: card.dataset.dob
}));

let auth = null, db = null, currentUser = null, allRecords = [], showAll = false;
let firebaseReady = false;

function parseDate(iso) {
  const [y,m,d] = iso.split("-").map(Number);
  return new Date(y,m-1,d,12);
}
function fmtDate(iso) {
  return parseDate(iso).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"});
}
function nextBirthday(iso) {
  const b = parseDate(iso), now = new Date();
  const today = new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);
  let next = new Date(today.getFullYear(),b.getMonth(),b.getDate(),12);
  if (next < today) next.setFullYear(today.getFullYear()+1);
  return {days:Math.round((next-today)/86400000),next};
}
function renderBirthdayCards(filter="") {
  const colors = ["green","soon","purple"];
  let shown = 0;
  cards.forEach((card,index) => {
    const name = card.dataset.name;
    const match = name.toLowerCase().includes(filter.toLowerCase());
    card.hidden = !match;
    if (!match) return;
    shown++;
    const b = nextBirthday(card.dataset.dob);
    const pill = card.querySelector(".countdown");
    pill.className = "countdown";
    if (b.days === 0) {
      pill.classList.add("today");
      pill.textContent = "🎂 Birthday today!";
    } else {
      pill.classList.add(b.days <= 7 ? "soon" : colors[index % colors.length]);
      pill.textContent = `🎂 ${b.days} day${b.days === 1 ? "" : "s"} left`;
    }
  });
  $("friend-count").textContent = shown;
  $("footer-count").textContent = friends.length;
  $("birthday-count").textContent = friends.length;
  $("food-friend").innerHTML = '<option value="">Select Friend</option>' +
    friends.map(f => `<option value="${escapeHtml(f.name)}">${escapeHtml(f.name)}</option>`).join("");
  const todayNames = friends.filter(f => nextBirthday(f.dob).days === 0).map(f => f.name);
  $("birthday-alert").hidden = todayNames.length === 0;
  $("birthday-alert").textContent = todayNames.length
    ? `🎉 Today is ${todayNames.join(" & ")}'s birthday! Wish them a happy birthday!`
    : "";
}
function isAdmin() {
  return !!currentUser && ADMIN_EMAILS.includes((currentUser.email || "").toLowerCase());
}
function escapeHtml(s="") {
  return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function showStatus(id,msg,isError=false) {
  $(id).textContent = msg;
  $(id).style.color = isError ? "#ff9ab8" : "#bce8d8";
}
function saveLocalRecords() {
  localStorage.setItem("birthdayFoodRecords", JSON.stringify(allRecords));
}
function renderHistory() {
  const box = $("food-history");
  box.innerHTML = "";
  const records = [...allRecords].sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  const list = showAll ? records : records.slice(0,5);
  if (!list.length) {
    box.innerHTML = '<p class="muted small">No food records yet. Add your first memory below.</p>';
    return;
  }
  list.forEach(r => {
    const item = document.createElement("div");
    item.className = "history-item";
    item.innerHTML = `<div class="mini-avatar">🍰</div>
      <div class="history-main"><strong>${escapeHtml(r.friend)}</strong>
      <span>🍕 ${escapeHtml(r.item)}</span>${r.notes ? `<span>${escapeHtml(r.notes)}</span>` : ""}
      <div class="record-actions"><button data-edit="${escapeHtml(r.id)}">Edit</button><button data-delete="${escapeHtml(r.id)}">Delete</button></div></div>
      <div class="history-date">${r.date ? fmtDate(r.date) : ""}</div>`;
    box.appendChild(item);
  });
}
function initFirebase() {
  const configMissing = firebaseConfig.apiKey.startsWith("PASTE_") || firebaseConfig.projectId.startsWith("YOUR_");
  if (!window.firebase || configMissing) {
    $("auth-status").textContent = "Preview mode: Firebase config যোগ করা হয়নি। Birthday tracker এবং food records এই browser-এ কাজ করবে।";
    $("food-status").textContent = "Local mode: এই browser-এ record থাকবে; অন্য বন্ধুদের সঙ্গে online share হবে না.";
    $("login-form").querySelector('button[type="submit"]').disabled = true;
    currentUser = null;
    allRecords = JSON.parse(localStorage.getItem("birthdayFoodRecords") || "[]");
    renderHistory();
    return;
  }
  try {
    firebase.initializeApp(firebaseConfig);
    auth = firebase.auth();
    db = firebase.firestore();
    firebaseReady = true;
    auth.onAuthStateChanged(user => {
      currentUser = user;
      $("logout-btn").hidden = !user;
      $("login-form").querySelector('button[type="submit"]').hidden = !!user;
      $("email").disabled = !!user;
      $("password").disabled = !!user;
      $("auth-status").textContent = user
        ? (isAdmin() ? `Logged in as ${user.email}. Admin access enabled.` : `Signed in as ${user.email}, but this account is not approved as admin.`)
        : "Friends can view the page. Approved admins can manage records after login.";
      renderHistory();
    });
    db.collection("foodRecords").onSnapshot(snap => {
      allRecords = snap.docs.map(d => ({id:d.id,...d.data()}));
      renderHistory();
    }, err => showStatus("food-status","Could not load records: "+err.message,true));
  } catch (e) {
    showStatus("auth-status","Firebase setup error: "+e.message,true);
  }
}

$("search").addEventListener("input", e => renderBirthdayCards(e.target.value));
$("login-form").addEventListener("submit", async e => {
  e.preventDefault();
  if (!firebaseReady) {
    showStatus("auth-status","Online login চালু করতে আগে Firebase config যোগ করতে হবে.",true);
    return;
  }
  try {
    await auth.signInWithEmailAndPassword($("email").value.trim(), $("password").value);
    $("password").value = "";
  } catch (err) {
    showStatus("auth-status",err.message,true);
  }
});
$("logout-btn").addEventListener("click", () => auth && auth.signOut());

$("food-form").addEventListener("submit", async e => {
  e.preventDefault();
  const record = {
    id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
    friend: $("food-friend").value,
    item: $("food-item").value.trim(),
    date: $("food-date").value,
    notes: $("food-notes").value.trim(),
    createdAt: new Date().toISOString()
  };
  if (!record.friend || !record.item || !record.date) {
    showStatus("food-status","Please fill in friend, food and date.",true);
    return;
  }
  try {
    if (firebaseReady) {
      if (!isAdmin()) {
        showStatus("food-status","Firebase mode-এ শুধু approved admin record যোগ করতে পারবেন.",true);
        return;
      }
      delete record.id;
      record.createdBy = currentUser.email;
      await db.collection("foodRecords").add(record);
      showStatus("food-status","Record saved online.");
    } else {
      allRecords.push(record);
      saveLocalRecords();
      renderHistory();
      showStatus("food-status","Record এই browser-এ save হয়েছে। Online share করতে Firebase setup করতে হবে.");
    }
    e.target.reset();
    $("food-date").value = new Date().toISOString().slice(0,10);
  } catch (err) {
    showStatus("food-status","Save failed: "+err.message,true);
  }
});
$("view-all").addEventListener("click", () => {
  showAll = !showAll;
  $("view-all").textContent = showAll ? "Show Less ↑" : "View All →";
  renderHistory();
});
$("food-history").addEventListener("click", async e => {
  const editId = e.target.dataset.edit;
  const deleteId = e.target.dataset.delete;
  if (firebaseReady && !isAdmin()) {
    showStatus("food-status","Only approved admins can edit or delete online records.",true);
    return;
  }
  if (editId) {
    const r = allRecords.find(x => x.id === editId);
    if (!r) return;
    const item = prompt("Food / item:",r.item);
    if (item === null) return;
    const notes = prompt("Notes:",r.notes || "");
    if (notes === null) return;
    const date = prompt("Date (YYYY-MM-DD):",r.date);
    if (!date) return;
    try {
      if (firebaseReady) {
        await db.collection("foodRecords").doc(editId).update({item:item.trim(),notes:notes.trim(),date,updatedAt:new Date().toISOString()});
      } else {
        Object.assign(r,{item:item.trim(),notes:notes.trim(),date});
        saveLocalRecords();
        renderHistory();
      }
      showStatus("food-status","Record updated.");
    } catch (err) { showStatus("food-status",err.message,true); }
  }
  if (deleteId && confirm("Delete this food record?")) {
    try {
      if (firebaseReady) await db.collection("foodRecords").doc(deleteId).delete();
      else {
        allRecords = allRecords.filter(r => r.id !== deleteId);
        saveLocalRecords();
        renderHistory();
      }
      showStatus("food-status","Record deleted.");
    } catch (err) { showStatus("food-status",err.message,true); }
  }
});

renderBirthdayCards();
$("food-date").value = new Date().toISOString().slice(0,10);
initFirebase();








// SERVICE WORKER REGISTER

if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./service-worker.js")
            .then(registration => {
                console.log("PWA Ready:", registration.scope);
            })
            .catch(error => {
                console.error("PWA Error:", error);
            });
    });
}


// INSTALL APP SYSTEM

let deferredPrompt;

const installContainer =
    document.getElementById("installContainer");

const installBtn =
    document.getElementById("installBtn");

window.addEventListener("beforeinstallprompt", (event) => {

    event.preventDefault();

    deferredPrompt = event;

    installContainer.hidden = false;

});

installBtn.addEventListener("click", async () => {

    if (!deferredPrompt) return;

    deferredPrompt.prompt();

    const result = await deferredPrompt.userChoice;

    if (result.outcome === "accepted") {
        console.log("App Installed");
    }

    deferredPrompt = null;

    installContainer.hidden = true;

});

window.addEventListener("appinstalled", () => {

    installContainer.hidden = true;

    console.log("Installation Complete!");

});