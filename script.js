
const $ = (id) => document.getElementById(id);

const API_URL =
  "https://social-page-manager-api.daltiri890.workers.dev";

const SESSION_KEY = "spm_session";
const PAGE_KEY = "spm_selected_page";

let posts = [];
let facebookUser = null;
let facebookPages = [];
let selectedPage = localStorage.getItem(PAGE_KEY) || "";

try {
  posts = JSON.parse(localStorage.getItem("spm_posts") || "[]");
  if (!Array.isArray(posts)) posts = [];
} catch {
  posts = [];
}

// =====================================
// HTML ESCAPE
// =====================================

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// =====================================
// FACEBOOK SESSION
// =====================================

function receiveFacebookSession() {
  const params = new URLSearchParams(
    window.location.hash.substring(1)
  );

  const session = params.get("session");

  if (session) {
    localStorage.setItem(SESSION_KEY, session);

    history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search
    );
  }

  const failed = new URLSearchParams(
    window.location.search
  ).get("facebook_login");

  if (failed === "failed") {
    alert("Facebook login was cancelled or failed.");
    history.replaceState(
      null,
      "",
      window.location.pathname
    );
  }

  return session || localStorage.getItem(SESSION_KEY);
}

let sessionId = receiveFacebookSession();

// =====================================
// API REQUEST
// =====================================

async function apiRequest(endpoint, options = {}) {
  if (!sessionId) {
    throw new Error("Please connect Facebook first.");
  }

  const response = await fetch(API_URL + endpoint, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + sessionId,
      ...(options.headers || {})
    }
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "API request failed");
  }

  return data;
}

// =====================================
// FACEBOOK UI
// =====================================

function setupFacebookUI() {
  const banner = document.querySelector(".connect-banner");

  if (!banner) return;

  let panel = document.getElementById("facebookPanel");

  if (!panel) {
    panel = document.createElement("div");
    panel.id = "facebookPanel";
    panel.className = "connect-banner";
    panel.style.marginTop = "15px";
    banner.insertAdjacentElement("afterend", panel);
  }

  panel.innerHTML = `
    <div style="width:100%">
      <h3 id="fbAccountName">Checking Facebook connection...</h3>
      <p id="fbStatus">Please wait...</p>
      <div style="margin-top:15px">
        <label for="facebookPageSelect">Select Facebook Page</label>
        <select id="facebookPageSelect"
          style="display:block;width:100%;max-width:400px;padding:12px;margin-top:8px;border-radius:8px">
          <option value="">Loading Pages...</option>
        </select>
      </div>
      <button id="disconnectFacebook"
        class="light-btn"
        style="margin-top:15px">
        Disconnect
      </button>
    </div>
  `;

  $("facebookPageSelect").addEventListener("change", event => {
    selectedPage = event.target.value;
    localStorage.setItem(PAGE_KEY, selectedPage);
  });

  $("disconnectFacebook").addEventListener("click", disconnectFacebook);
}

// =====================================
// LOAD FACEBOOK DATA
// =====================================

async function loadFacebookData() {
  setupFacebookUI();

  const banner = document.querySelector(".connect-banner");
  const panel = $("facebookPanel");

  if (!sessionId) {
    $("fbAccountName").textContent = "Facebook Not Connected";
    $("fbStatus").textContent = "Connect your Facebook account to continue.";
    $("facebookPageSelect").innerHTML =
      '<option value="">No Pages Available</option>';

    if (banner) banner.style.display = "flex";
    panel.style.display = "none";
    return;
  }

  panel.style.display = "block";

  if (banner) {
    banner.style.display = "none";
  }

  $("fbAccountName").textContent = "Facebook Connected";
  $("fbStatus").textContent = "Loading account information...";

  try {
    const [userResult, pageResult] = await Promise.all([
      apiRequest("/api/me"),
      apiRequest("/api/pages")
    ]);

    facebookUser = userResult;
    facebookPages = pageResult.data || [];

    $("fbAccountName").textContent =
      "Connected: " + (facebookUser.name || "Facebook Account");

    if (!facebookPages.length) {
      $("fbStatus").textContent =
        "Account connected, but no authorized Facebook Pages were found.";

      $("facebookPageSelect").innerHTML =
        '<option value="">No Facebook Pages Found</option>';

      return;
    }

    $("fbStatus").textContent =
      facebookPages.length + " Facebook Page(s) connected successfully.";

    $("facebookPageSelect").innerHTML =
      '<option value="">Select a Facebook Page</option>' +
      facebookPages.map(page => `
        <option value="${escapeHTML(page.id)}">
          ${escapeHTML(page.name)}
        </option>
      `).join("");

    const validSelection = facebookPages.some(
      page => page.id === selectedPage
    );

    if (!validSelection) {
      selectedPage = facebookPages[0].id;
      localStorage.setItem(PAGE_KEY, selectedPage);
    }

    $("facebookPageSelect").value = selectedPage;

    const status = document.querySelector(".top-right");

    if (status) {
      status.innerHTML = `
        <span class="status-dot"></span>
        <span>Facebook Connected</span>
      `;
    }

  } catch (error) {
    $("fbAccountName").textContent = "Connection Error";
    $("fbStatus").textContent = error.message;

    if (
      error.message.includes("connect Facebook") ||
      error.message.includes("Session")
    ) {
      localStorage.removeItem(SESSION_KEY);
      sessionId = null;
    }

    if (banner) banner.style.display = "flex";
    panel.style.display = "none";
  }
}

// =====================================
// DISCONNECT FACEBOOK
// =====================================

async function disconnectFacebook() {
  if (!confirm("Disconnect your Facebook account?")) return;

  try {
    await apiRequest("/api/auth/logout", {
      method: "POST"
    });
  } catch (error) {
    console.error(error);
  }

  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(PAGE_KEY);

  sessionId = null;
  selectedPage = "";
  facebookUser = null;
  facebookPages = [];

  location.reload();
}

// =====================================
// LOCAL DRAFTS
// =====================================

function savePosts() {
  localStorage.setItem("spm_posts", JSON.stringify(posts));
  renderPosts();
}

function renderPosts() {
  $("postCount").textContent = posts.length;

  const container = $("recentPosts");

  if (!posts.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span>📝</span>
        <h3>No posts yet</h3>
        <p>Create your first post to get started.</p>
      </div>`;
    return;
  }

  container.innerHTML = posts.slice().reverse().map(post => `
    <article class="post-card">
      <button class="delete-btn" data-delete="${post.id}">
        Delete
      </button>
      <small>Draft · ${escapeHTML(post.date)}</small>
      <p>${escapeHTML(post.text)}</p>
      ${post.image ? `
        <img src="${escapeHTML(post.image)}"
          alt="Post image"
          onerror="this.style.display='none'">
      ` : ""}
    </article>
  `).join("");
}

// =====================================
// POST MODAL
// =====================================

function openModal() {
  $("postModal").classList.add("show");
}

function closeModal() {
  $("postModal").classList.remove("show");
}

$("createPost").addEventListener("click", openModal);
$("closeModal").addEventListener("click", closeModal);

$("savePost").addEventListener("click", () => {
  const text = $("postText").value.trim();
  const image = $("postImage").value.trim();

  if (!text) {
    alert("Please write your post first.");
    return;
  }

  if (image && !/^https?:\/\//i.test(image)) {
    alert("Please enter a valid image URL.");
    return;
  }

  posts.push({
    id: Date.now(),
    text,
    image,
    date: new Date().toLocaleDateString()
  });

  savePosts();

  $("postText").value = "";
  $("postImage").value = "";

  closeModal();
  alert("Draft saved successfully!");
});

// =====================================
// DELETE DRAFT
// =====================================

$("recentPosts").addEventListener("click", event => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;

  if (!confirm("Delete this draft?")) return;

  posts = posts.filter(
    post => post.id !== Number(button.dataset.delete)
  );

  savePosts();
});

// =====================================
// SIDEBAR
// =====================================

$("menuBtn").addEventListener("click", () => {
  $("sidebar").classList.toggle("open");
});

document.querySelectorAll(".nav").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    const page = button.dataset.page;

    $("pageTitle").textContent =
      page.charAt(0).toUpperCase() + page.slice(1);

    $("sidebar").classList.remove("open");

    if (page === "posts") {
      $("recentPosts").scrollIntoView({ behavior: "smooth" });
    } else if (page === "dashboard") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      alert(page + " module will be developed in the next phase.");
    }
  });
});

// =====================================
// QUICK ACTIONS
// =====================================

document.querySelectorAll("[data-action]").forEach(button => {
  button.addEventListener("click", () => {
    const action = button.dataset.action;

    if (action === "create") {
      openModal();
    } else if (action === "posts") {
      $("pageTitle").textContent = "Posts";
      $("recentPosts").scrollIntoView({ behavior: "smooth" });
    } else {
      alert(action + " module will be developed in the next phase.");
    }
  });
});

$("viewAll").addEventListener("click", () => {
  $("pageTitle").textContent = "Posts";
  $("recentPosts").scrollIntoView({ behavior: "smooth" });
});

// =====================================
// FACEBOOK LOGIN
// =====================================

$("connectBtn").addEventListener("click", () => {
  window.location.href = API_URL + "/api/auth/login";
});

// =====================================
// APPLICATION START
// =====================================

renderPosts();
loadFacebookData();

console.log("SOCIAL PAGE MANAGER CONNECTED VERSION LOADED");
