
/* ==========================================
   SOCIAL PAGE MANAGER
   COMPLETE FRONTEND APPLICATION
   FACEBOOK LIVE DASHBOARD
========================================== */

const $ = (id) => document.getElementById(id);

const API_URL =
  "https://social-page-manager-api.daltiri890.workers.dev";

const SESSION_KEY = "spm_session";
const PAGE_KEY = "spm_selected_page";

let posts = [];
let facebookUser = null;
let facebookPages = [];
let selectedPage = localStorage.getItem(PAGE_KEY) || "";
let sessionId = null;
let dashboardLoading = false;

// ==========================================
// LOAD LOCAL DRAFTS
// ==========================================

try {
  posts = JSON.parse(
    localStorage.getItem("spm_posts") || "[]"
  );

  if (!Array.isArray(posts)) posts = [];

} catch {
  posts = [];
}

// ==========================================
// HTML ESCAPE
// ==========================================

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// ==========================================
// FACEBOOK SESSION
// ==========================================

function receiveFacebookSession() {

  const params = new URLSearchParams(
    window.location.hash.substring(1)
  );

  const session = params.get("session");

  if (session) {

    localStorage.setItem(
      SESSION_KEY,
      session
    );

    history.replaceState(
      null,
      "",
      window.location.pathname +
      window.location.search
    );
  }

  const failed = new URLSearchParams(
    window.location.search
  ).get("facebook_login");

  if (failed === "failed") {

    alert(
      "Facebook login was cancelled or failed."
    );

    history.replaceState(
      null,
      "",
      window.location.pathname
    );
  }

  return (
    session ||
    localStorage.getItem(SESSION_KEY)
  );
}

sessionId = receiveFacebookSession();

// ==========================================
// API REQUEST
// ==========================================

async function apiRequest(endpoint, options = {}) {

  if (!sessionId) {
    throw new Error(
      "Please connect Facebook first."
    );
  }

  const response = await fetch(
    API_URL + endpoint,
    {
      ...options,

      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + sessionId,
        ...(options.headers || {})
      }
    }
  );

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(
      "Invalid API response."
    );
  }

  if (!response.ok) {
    throw new Error(
      data.error || "API request failed"
    );
  }

  return data;
}

// ==========================================
// FORMAT NUMBERS
// ==========================================

function formatNumber(value) {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "Unavailable";
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number.toLocaleString()
    : "Unavailable";
}

// ==========================================
// FACEBOOK UI
// ==========================================

function setupFacebookUI() {

  const banner = document.querySelector(
    ".connect-banner"
  );

  if (!banner) return;

  let panel = $("facebookPanel");

  if (!panel) {

    panel = document.createElement("div");

    panel.id = "facebookPanel";
    panel.className = "connect-banner";
    panel.style.marginTop = "15px";

    banner.insertAdjacentElement(
      "afterend",
      panel
    );
  }

  panel.innerHTML = `
    <div style="width:100%">

      <h3 id="fbAccountName">
        Checking Facebook connection...
      </h3>

      <p id="fbStatus">
        Please wait...
      </p>

      <div style="margin-top:15px">

        <label for="facebookPageSelect">
          Select Facebook Page
        </label>

        <select
          id="facebookPageSelect"
          style="
            display:block;
            width:100%;
            max-width:400px;
            padding:12px;
            margin-top:8px;
            border-radius:8px;
          "
        >
          <option value="">
            Loading Pages...
          </option>
        </select>

      </div>

      <button
        id="disconnectFacebook"
        class="light-btn"
        style="margin-top:15px"
      >
        Disconnect
      </button>

    </div>
  `;

  // LIVE DASHBOARD CONTAINER

  let livePanel = $("liveDashboard");

  if (!livePanel) {

    livePanel = document.createElement("div");

    livePanel.id = "liveDashboard";

    livePanel.style.cssText = `
      background:white;
      color:#172033;
      padding:20px;
      border-radius:12px;
      margin-top:20px;
      width:100%;
      box-sizing:border-box;
    `;

    panel.insertAdjacentElement(
      "afterend",
      livePanel
    );
  }

  // PAGE CHANGE

  $("facebookPageSelect").addEventListener(
    "change",
    async event => {

      selectedPage = event.target.value;

      localStorage.setItem(
        PAGE_KEY,
        selectedPage
      );

      await loadLiveDashboard();
    }
  );

  // DISCONNECT

  $("disconnectFacebook").addEventListener(
    "click",
    disconnectFacebook
  );
}

// ==========================================
// LOAD FACEBOOK ACCOUNT AND PAGES
// ==========================================

async function loadFacebookData() {

  setupFacebookUI();

  const banner = document.querySelector(
    ".connect-banner"
  );

  const panel = $("facebookPanel");
  const livePanel = $("liveDashboard");

  if (!panel) return;

  if (!sessionId) {

    $("fbAccountName").textContent =
      "Facebook Not Connected";

    $("fbStatus").textContent =
      "Connect your Facebook account to continue.";

    $("facebookPageSelect").innerHTML =
      '<option value="">No Pages Available</option>';

    if (banner) {
      banner.style.display = "flex";
    }

    panel.style.display = "none";

    if (livePanel) {
      livePanel.style.display = "none";
    }

    return;
  }

  panel.style.display = "block";

  if (banner) {
    banner.style.display = "none";
  }

  if (livePanel) {
    livePanel.style.display = "block";
  }

  $("fbAccountName").textContent =
    "Facebook Connected";

  $("fbStatus").textContent =
    "Loading account information...";

  try {

    const [userResult, pageResult] =
      await Promise.all([
        apiRequest("/api/me"),
        apiRequest("/api/pages")
      ]);

    facebookUser = userResult;

    facebookPages = pageResult.data || [];

    $("fbAccountName").textContent =
      "Connected: " +
      (facebookUser.name || "Facebook Account");

    if (!facebookPages.length) {

      $("fbStatus").textContent =
        "No authorized Facebook Pages found.";

      $("facebookPageSelect").innerHTML =
        '<option value="">No Facebook Pages Found</option>';

      if (livePanel) {
        livePanel.innerHTML =
          "<p>No Facebook Pages available.</p>";
      }

      return;
    }

    $("fbStatus").textContent =
      facebookPages.length +
      " Facebook Page(s) connected successfully.";

    $("facebookPageSelect").innerHTML =
      '<option value="">Select a Facebook Page</option>' +

      facebookPages.map(page => `
        <option value="${escapeHTML(page.id)}">
          ${escapeHTML(page.name)}
        </option>
      `).join("");

    // RESTORE SAVED PAGE

    const validSelection =
      facebookPages.some(
        page => page.id === selectedPage
      );

    if (!validSelection) {

      selectedPage = facebookPages[0].id;

      localStorage.setItem(
        PAGE_KEY,
        selectedPage
      );
    }

    $("facebookPageSelect").value =
      selectedPage;

    // FACEBOOK STATUS

    const status = document.querySelector(
      ".top-right"
    );

    if (status) {

      status.innerHTML = `
        <span class="status-dot"></span>
        <span>Facebook Connected</span>
      `;
    }

    // LOAD LIVE DASHBOARD

    await loadLiveDashboard();

  } catch (error) {

    $("fbAccountName").textContent =
      "Connection Error";

    $("fbStatus").textContent =
      error.message;

    if (
      error.message.includes("connect Facebook") ||
      error.message.includes("Session")
    ) {

      localStorage.removeItem(SESSION_KEY);

      sessionId = null;
    }

    if (banner) {
      banner.style.display = "flex";
    }

    panel.style.display = "none";

    if (livePanel) {
      livePanel.style.display = "none";
    }

    console.error(
      "Facebook Connection Error:",
      error
    );
  }
}

// ==========================================
// LIVE FACEBOOK DASHBOARD
// ==========================================

async function loadLiveDashboard() {

  const container = $("liveDashboard");

  if (!container) return;

  if (!sessionId || !selectedPage) {

    container.innerHTML = `
      <h3>Live Dashboard</h3>
      <p>Please select a Facebook Page.</p>
    `;

    return;
  }

  if (dashboardLoading) return;

  dashboardLoading = true;

  container.innerHTML = `
    <h3>Live Facebook Dashboard</h3>
    <p>Loading live Facebook data...</p>
  `;

  try {

    const data = await apiRequest(
      "/api/dashboard?pageId=" +
      encodeURIComponent(selectedPage)
    );

    if (selectedPage !== data.page?.id) {
      return;
    }

    const followers =
      data.page?.followers ?? null;

    const engagement =
      data.engagementTotal ?? null;

    const recentPosts =
      data.posts || [];

    const errors =
      data.errors || {};

    // LIVE DASHBOARD HTML

    container.innerHTML = `

      <div style="
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:10px;
        flex-wrap:wrap;
      ">

        <div>
          <h2 style="margin:0 0 5px">
            Live Dashboard
          </h2>

          <small style="color:#64748b">
            ${escapeHTML(data.page?.name || "Facebook Page")}
          </small>
        </div>

        <span style="
          background:#dcfce7;
          color:#166534;
          padding:6px 10px;
          border-radius:20px;
          font-size:12px;
        ">
          Facebook API
        </span>

      </div>

      <div style="
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:12px;
        margin:20px 0;
      ">

        <div style="
          background:#eff6ff;
          padding:16px;
          border-radius:10px;
        ">
          <small>Followers</small>

          <h2 style="margin:8px 0">
            ${formatNumber(followers)}
          </h2>
        </div>

        <div style="
          background:#f0fdf4;
          padding:16px;
          border-radius:10px;
        ">
          <small>Engagement (28 days)</small>

          <h2 style="margin:8px 0">
            ${formatNumber(engagement)}
          </h2>
        </div>

        <div style="
          background:#f5f3ff;
          padding:16px;
          border-radius:10px;
        ">
          <small>Recent Posts</small>

          <h2 style="margin:8px 0">
            ${recentPosts.length}
          </h2>
        </div>

      </div>

      <h3 style="margin-bottom:12px">
        Recent Facebook Posts
      </h3>

      <div id="liveRecentPosts">

        ${
          recentPosts.length

            ? recentPosts.map(post => `

              <article style="
                border-bottom:1px solid #e2e8f0;
                padding:15px 0;
              ">

                ${
                  post.full_picture
                    ? `
                      <img
                        src="${escapeHTML(post.full_picture)}"
                        alt="Facebook post"
                        style="
                          width:100%;
                          max-height:220px;
                          object-fit:cover;
                          border-radius:8px;
                        "
                      >
                    `
                    : ""
                }

                <p style="
                  line-height:1.6;
                  white-space:pre-wrap;
                ">
                  ${escapeHTML(
                    post.message || "No text in this post"
                  )}
                </p>

                <small style="color:#64748b">
                  ${
                    post.created_time
                      ? escapeHTML(
                          new Date(
                            post.created_time
                          ).toLocaleString()
                        )
                      : ""
                  }
                </small>

                ${
                  post.permalink_url
                    ? `
                      <p>
                        <a
                          href="${escapeHTML(post.permalink_url)}"
                          target="_blank"
                          rel="noopener"
                        >
                          View Facebook Post
                        </a>
                      </p>
                    `
                    : ""
                }

              </article>

            `).join("")

            : "<p>No recent Facebook posts found.</p>"
        }

      </div>

      <div style="margin-top:18px">

        <button
          id="refreshLiveDashboard"
          style="
            padding:12px 18px;
            border:0;
            border-radius:8px;
            background:#155eef;
            color:white;
            cursor:pointer;
          "
        >
          Refresh Live Data
        </button>

      </div>

      ${
        errors.page ||
        errors.posts ||
        errors.insights

          ? `
            <div style="
              margin-top:15px;
              padding:12px;
              border-radius:8px;
              background:#fff7ed;
              color:#9a3412;
              font-size:13px;
            ">

              <strong>Some Facebook data could not load.</strong>

              ${errors.page
                ? `<p>Followers: ${escapeHTML(errors.page)}</p>`
                : ""}

              ${errors.posts
                ? `<p>Posts: ${escapeHTML(errors.posts)}</p>`
                : ""}

              ${errors.insights
                ? `<p>Engagement: ${escapeHTML(errors.insights)}</p>`
                : ""}

            </div>
          `
          : ""
      }

    `;

    // REFRESH BUTTON

    const refreshButton = $(
      "refreshLiveDashboard"
    );

    if (refreshButton) {

      refreshButton.addEventListener(
        "click",
        loadLiveDashboard
      );
    }

    console.log(
      "LIVE FACEBOOK DASHBOARD:",
      data
    );

  } catch (error) {

    container.innerHTML = `

      <h3>Live Dashboard Error</h3>

      <p style="color:#dc2626">
        ${escapeHTML(error.message)}
      </p>

      <button
        id="retryLiveDashboard"
        style="
          padding:12px 18px;
          border:0;
          border-radius:8px;
          background:#155eef;
          color:white;
        "
      >
        Try Again
      </button>

    `;

    const retryButton = $(
      "retryLiveDashboard"
    );

    if (retryButton) {

      retryButton.addEventListener(
        "click",
        loadLiveDashboard
      );
    }

    console.error(
      "Live Dashboard Error:",
      error
    );

  } finally {

    dashboardLoading = false;
  }
}

// ==========================================
// DISCONNECT FACEBOOK
// ==========================================

async function disconnectFacebook() {

  if (
    !confirm(
      "Disconnect your Facebook account?"
    )
  ) {
    return;
  }

  try {

    await apiRequest(
      "/api/auth/logout",
      {
        method: "POST"
      }
    );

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

// ==========================================
// LOCAL DRAFTS
// ==========================================

function savePosts() {

  localStorage.setItem(
    "spm_posts",
    JSON.stringify(posts)
  );

  renderPosts();
}

function renderPosts() {

  $("postCount").textContent =
    posts.length;

  const container = $("recentPosts");

  if (!container) return;

  if (!posts.length) {

    container.innerHTML = `

      <div class="empty-state">

        <span>📝</span>

        <h3>No posts yet</h3>

        <p>
          Create your first post to get started.
        </p>

      </div>

    `;

    return;
  }

  container.innerHTML = posts
    .slice()
    .reverse()
    .map(post => `

      <article class="post-card">

        <button
          class="delete-btn"
          data-delete="${post.id}"
        >
          Delete
        </button>

        <small>
          Draft · ${escapeHTML(post.date)}
        </small>

        <p>
          ${escapeHTML(post.text)}
        </p>

        ${
          post.image
            ? `
              <img
                src="${escapeHTML(post.image)}"
                alt="Post image"
                onerror="this.style.display='none'"
              >
            `
            : ""
        }

      </article>

    `).join("");
}

// ==========================================
// POST MODAL
// ==========================================

function openModal() {

  $("postModal").classList.add("show");
}

function closeModal() {

  $("postModal").classList.remove("show");
}

$("createPost").addEventListener(
  "click",
  openModal
);

$("closeModal").addEventListener(
  "click",
  closeModal
);

$("savePost").addEventListener(
  "click",
  () => {

    const text =
      $("postText").value.trim();

    const image =
      $("postImage").value.trim();

    if (!text) {

      alert("Please write your post first.");

      return;
    }

    if (
      image &&
      !/^https?:\/\//i.test(image)
    ) {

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
  }
);

// ==========================================
// DELETE DRAFT
// ==========================================

$("recentPosts").addEventListener(
  "click",
  event => {

    const button =
      event.target.closest("[data-delete]");

    if (!button) return;

    if (!confirm("Delete this draft?")) {
      return;
    }

    posts = posts.filter(
      post =>
        post.id !== Number(button.dataset.delete)
    );

    savePosts();
  }
);

// ==========================================
// SIDEBAR
// ==========================================

$("menuBtn").addEventListener(
  "click",
  () => {

    $("sidebar").classList.toggle("open");
  }
);

document.querySelectorAll(".nav").forEach(
  button => {

    button.addEventListener(
      "click",
      () => {

        document.querySelectorAll(".nav").forEach(
          item => {
            item.classList.remove("active");
          }
        );

        button.classList.add("active");

        const page = button.dataset.page;

        $("pageTitle").textContent =
          page.charAt(0).toUpperCase() +
          page.slice(1);

        $("sidebar").classList.remove("open");

        if (page === "posts") {

          $("recentPosts").scrollIntoView({
            behavior: "smooth"
          });

        } else if (page === "dashboard") {

          window.scrollTo({
            top: 0,
            behavior: "smooth"
          });

        } else {

          alert(
            page +
            " module will be developed in the next phase."
          );
        }
      }
    );
  }
);

// ==========================================
// QUICK ACTIONS
// ==========================================

document.querySelectorAll(
  "[data-action]"
).forEach(button => {

  button.addEventListener(
    "click",
    () => {

      const action = button.dataset.action;

      if (action === "create") {

        openModal();

      } else if (action === "posts") {

        $("pageTitle").textContent = "Posts";

        $("recentPosts").scrollIntoView({
          behavior: "smooth"
        });

      } else {

        alert(
          action +
          " module will be developed in the next phase."
        );
      }
    }
  );
});

// ==========================================
// VIEW ALL POSTS
// ==========================================

$("viewAll").addEventListener(
  "click",
  () => {

    $("pageTitle").textContent = "Posts";

    $("recentPosts").scrollIntoView({
      behavior: "smooth"
    });
  }
);

// ==========================================
// FACEBOOK LOGIN
// ==========================================

$("connectBtn").addEventListener(
  "click",
  () => {

    window.location.href =
      API_URL + "/api/auth/login";
  }
);

// ==========================================
// APPLICATION START
// ==========================================

renderPosts();

loadFacebookData();

console.log(
  "SOCIAL PAGE MANAGER LIVE DASHBOARD LOADED"
);
