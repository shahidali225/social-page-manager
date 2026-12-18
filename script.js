
/* ==========================================
   SOCIAL PAGE MANAGER
   COMPLETE FRONTEND APPLICATION
   FACEBOOK DASHBOARD + INSIGHTS + COMMENTS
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

let currentPage = "dashboard";
let currentInsightMetric = "page_impressions";

let commentsPosts = [];
let commentsCache = {};

let dashboardRequestId = 0;
let moduleRequestId = 0;


// ==========================================
// LOAD LOCAL DRAFTS
// ==========================================

try {

  posts = JSON.parse(
    localStorage.getItem("spm_posts") || "[]"
  );

  if (!Array.isArray(posts)) {
    posts = [];
  }

} catch {

  posts = [];

}


// ==========================================
// HTML ESCAPE
// ==========================================

function escapeHTML(value) {

  return String(value ?? "").replace(/[&<>"']/g, char => ({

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
// MAIN MODULE CONTAINER
// ==========================================

function setupModuleView() {

  let container = $("moduleView");

  if (container) {
    return container;
  }

  container = document.createElement("section");

  container.id = "moduleView";

  container.style.cssText = `
    display:none;
    background:white;
    color:#172033;
    padding:20px;
    border-radius:12px;
    margin-top:20px;
    margin-bottom:20px;
    width:100%;
    box-sizing:border-box;
  `;

  const parent =
    document.querySelector(".content") ||
    document.querySelector("main") ||
    document.body;

  parent.appendChild(container);

  // Reply form submission

  container.addEventListener(
    "submit",
    async event => {

      const form = event.target.closest(
        "[data-reply-form]"
      );

      if (!form) return;

      event.preventDefault();

      await sendCommentReply(form);

    }
  );

  // Refresh and retry buttons

  container.addEventListener(
    "click",
    async event => {

      if (
        event.target.closest("[data-refresh-comments]")
      ) {

        await loadCommentsModule();

      }

      if (
        event.target.closest("[data-refresh-insights]")
      ) {

        await loadInsightsModule();

      }

      if (
        event.target.closest("[data-retry-module]")
      ) {

        if (currentPage === "insights") {
          await loadInsightsModule();
        }

        if (currentPage === "comments") {
          await loadCommentsModule();
        }

      }

    }
  );

  // Metric selector

  container.addEventListener(
    "change",
    async event => {

      if (event.target.id === "insightMetric") {

        currentInsightMetric = event.target.value;

        await loadInsightsModule();

      }

    }
  );

  return container;

}


// ==========================================
// FACEBOOK UI
// ==========================================

function setupFacebookUI() {

  const banner = document.querySelector(
    ".connect-banner:not(#facebookPanel)"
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

  // Live dashboard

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

  // Page change

  $("facebookPageSelect").addEventListener(
    "change",
    async event => {

      selectedPage = event.target.value;

      localStorage.setItem(
        PAGE_KEY,
        selectedPage
      );

      commentsCache = {};

      await loadLiveDashboard();

      if (currentPage === "insights") {
        await loadInsightsModule();
      }

      if (currentPage === "comments") {
        await loadCommentsModule();
      }

    }
  );

  // Disconnect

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
    ".connect-banner:not(#facebookPanel)"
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

    // Restore saved Page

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

    // Facebook status

    const status = document.querySelector(
      ".top-right"
    );

    if (status) {

      status.innerHTML = `

        <span class="status-dot"></span>

        <span>Facebook Connected</span>

      `;

    }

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

  const requestId = ++dashboardRequestId;

  container.innerHTML = `

    <h3>Live Facebook Dashboard</h3>

    <p>Loading live Facebook data...</p>

  `;

  try {

    const data = await apiRequest(
      "/api/dashboard?pageId=" +
      encodeURIComponent(selectedPage)
    );

    if (
      requestId !== dashboardRequestId ||
      selectedPage !== data.page?.id
    ) {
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

              <strong>
                Some Facebook data could not load.
              </strong>

              ${
                errors.page
                  ? `<p>Followers: ${escapeHTML(errors.page)}</p>`
                  : ""
              }

              ${
                errors.posts
                  ? `<p>Posts: ${escapeHTML(errors.posts)}</p>`
                  : ""
              }

              ${
                errors.insights
                  ? `<p>Engagement: ${escapeHTML(errors.insights)}</p>`
                  : ""
              }

            </div>

          `
          : ""
      }

    `;

    $("refreshLiveDashboard").addEventListener(
      "click",
      loadLiveDashboard
    );

    console.log(
      "LIVE FACEBOOK DASHBOARD:",
      data
    );

  } catch (error) {

    if (requestId !== dashboardRequestId) {
      return;
    }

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

    $("retryLiveDashboard").addEventListener(
      "click",
      loadLiveDashboard
    );

    console.error(
      "Live Dashboard Error:",
      error
    );

  }

}


// ==========================================
// FACEBOOK INSIGHTS
// ==========================================

async function loadInsightsModule() {

  const container = setupModuleView();

  if (!container) return;

  const requestId = ++moduleRequestId;

  if (!sessionId || !selectedPage) {

    container.innerHTML = `

      <h2>Facebook Insights</h2>

      <p>
        Please connect Facebook and select a Page first.
      </p>

    `;

    return;

  }

  container.innerHTML = `

    <h2>Facebook Insights</h2>

    <p>Loading Facebook Page insights...</p>

  `;

  try {

    const endpoint =

      "/api/insights?pageId=" +
      encodeURIComponent(selectedPage) +

      "&metric=" +
      encodeURIComponent(currentInsightMetric) +

      "&period=day";

    const result = await apiRequest(endpoint);

    if (
      requestId !== moduleRequestId ||
      currentPage !== "insights"
    ) {
      return;
    }

    const insights = result.data || [];

    container.innerHTML = `

      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
        flex-wrap:wrap;
        gap:12px;
      ">

        <div>

          <h2 style="margin:0">
            Facebook Insights
          </h2>

          <p style="color:#64748b">
            Live Page performance data
          </p>

        </div>

        <button
          data-refresh-insights
          style="
            background:#155eef;
            color:white;
            border:0;
            padding:10px 15px;
            border-radius:8px;
          "
        >
          Refresh
        </button>

      </div>

      <div style="margin:20px 0">

        <label for="insightMetric">
          Select Metric
        </label>

        <select
          id="insightMetric"
          style="
            display:block;
            width:100%;
            padding:12px;
            margin-top:8px;
            border:1px solid #ddd;
            border-radius:8px;
          "
        >

          <option
            value="page_impressions"
            ${currentInsightMetric === "page_impressions" ? "selected" : ""}
          >
            Page Impressions
          </option>

          <option
            value="page_post_engagements"
            ${currentInsightMetric === "page_post_engagements" ? "selected" : ""}
          >
            Post Engagements
          </option>

        </select>

      </div>

      <h3>Performance Results</h3>

      <div>

        ${
          insights.length

            ? insights.map(item => `

              <article style="
                padding:15px;
                margin:12px 0;
                background:#f8fafc;
                border:1px solid #e2e8f0;
                border-radius:10px;
              ">

                <strong>
                  ${escapeHTML(item.title || item.name || "Metric")}
                </strong>

                ${
                  (item.values || []).map(value => `

                    <div style="
                      margin-top:12px;
                      display:flex;
                      justify-content:space-between;
                      gap:10px;
                    ">

                      <span style="color:#64748b">

                        ${
                          value.end_time
                            ? escapeHTML(
                                new Date(value.end_time).toLocaleDateString()
                              )
                            : "Value"
                        }

                      </span>

                      <strong>

                        ${
                          typeof value.value === "object"
                            ? escapeHTML(JSON.stringify(value.value))
                            : escapeHTML(formatNumber(value.value))
                        }

                      </strong>

                    </div>

                  `).join("")
                }

              </article>

            `).join("")

            : `

              <p style="color:#64748b">
                No insight data returned by Facebook.
              </p>

            `
        }

      </div>

      <p style="
        color:#64748b;
        font-size:12px;
        margin-top:20px;
      ">

        Data availability depends on Facebook permissions
        and supported Page metrics.

      </p>

    `;

  } catch (error) {

    if (
      requestId !== moduleRequestId ||
      currentPage !== "insights"
    ) {
      return;
    }

    container.innerHTML = `

      <h2>Facebook Insights</h2>

      <div style="
        background:#fff7ed;
        color:#9a3412;
        padding:15px;
        border-radius:8px;
        margin:15px 0;
      ">

        <strong>
          Unable to load insights
        </strong>

        <p>
          ${escapeHTML(error.message)}
        </p>

      </div>

      <button
        data-retry-module
        style="
          background:#155eef;
          color:white;
          border:0;
          padding:12px 18px;
          border-radius:8px;
        "
      >
        Try Again
      </button>

    `;

  }

}


// ==========================================
// FACEBOOK COMMENTS - LOAD ONE POST
// ==========================================

async function loadCommentsForPost(postId) {

  const result = await apiRequest(

    "/api/comments?postId=" +
    encodeURIComponent(postId)

  );

  commentsCache[postId] =
    result.data || [];

  return commentsCache[postId];

}


// ==========================================
// FACEBOOK COMMENTS MODULE
// ==========================================

async function loadCommentsModule() {

  const container = setupModuleView();

  if (!container) return;

  const requestId = ++moduleRequestId;

  if (!sessionId || !selectedPage) {

    container.innerHTML = `

      <h2>Facebook Comments</h2>

      <p>
        Please connect Facebook and select a Page first.
      </p>

    `;

    return;

  }

  container.innerHTML = `

    <h2>Facebook Comments</h2>

    <p>
      Loading recent posts and comments...
    </p>

  `;

  try {

    const result = await apiRequest(

      "/api/dashboard?pageId=" +
      encodeURIComponent(selectedPage)

    );

    if (
      requestId !== moduleRequestId ||
      currentPage !== "comments"
    ) {
      return;
    }

    commentsPosts = result.posts || [];

    commentsCache = {};

    if (!commentsPosts.length) {

      container.innerHTML = `

        <h2>Facebook Comments</h2>

        <p>No recent Facebook posts found.</p>

        <button data-refresh-comments>
          Refresh
        </button>

      `;

      return;

    }

    // Load comments for recent posts

    await Promise.all(

      commentsPosts.map(async post => {

        try {

          await loadCommentsForPost(post.id);

        } catch (error) {

          commentsCache[post.id] = {

            error: error.message

          };

        }

      })

    );

    if (
      requestId !== moduleRequestId ||
      currentPage !== "comments"
    ) {
      return;
    }

    renderCommentsPage();

  } catch (error) {

    if (
      requestId !== moduleRequestId ||
      currentPage !== "comments"
    ) {
      return;
    }

    container.innerHTML = `

      <h2>Facebook Comments</h2>

      <p style="color:#dc2626">
        ${escapeHTML(error.message)}
      </p>

      <button data-refresh-comments>
        Try Again
      </button>

    `;

  }

}


// ==========================================
// RENDER COMMENTS
// ==========================================

function renderCommentsPage() {

  const container = $("moduleView");

  if (!container) return;

  container.innerHTML = `

    <div style="
      display:flex;
      justify-content:space-between;
      align-items:center;
      flex-wrap:wrap;
      gap:10px;
    ">

      <div>

        <h2 style="margin:0">
          Facebook Comments
        </h2>

        <p style="color:#64748b">
          Comments on your recent Page posts
        </p>

      </div>

      <button
        data-refresh-comments
        style="
          background:#155eef;
          color:white;
          border:0;
          padding:10px 15px;
          border-radius:8px;
        "
      >
        Refresh
      </button>

    </div>

    ${
      commentsPosts.map(post => {

        const comments = commentsCache[post.id];

        return `

          <article style="
            margin-top:20px;
            padding:15px;
            border:1px solid #e2e8f0;
            border-radius:10px;
          ">

            <p style="
              white-space:pre-wrap;
              line-height:1.6;
            ">

              ${escapeHTML(
                post.message || "Facebook post"
              )}

            </p>

            ${
              post.permalink_url
                ? `

                  <a
                    href="${escapeHTML(post.permalink_url)}"
                    target="_blank"
                    rel="noopener"
                  >
                    View Facebook Post
                  </a>

                `
                : ""
            }

            <div style="margin-top:15px">

              ${
                !comments

                  ? "<p>Loading comments...</p>"

                  : comments.error

                    ? `

                      <p style="color:#dc2626">
                        ${escapeHTML(comments.error)}
                      </p>

                    `

                    : !comments.length

                      ? "<p>No comments found on this post.</p>"

                      : comments.map(comment => `

                        <div style="
                          background:#f8fafc;
                          padding:12px;
                          border-radius:8px;
                          margin-top:10px;
                        ">

                          <strong>
                            ${escapeHTML(
                              comment.from?.name || "Facebook User"
                            )}
                          </strong>

                          <p style="
                            white-space:pre-wrap;
                            line-height:1.5;
                          ">

                            ${escapeHTML(comment.message || "")}

                          </p>

                          <small style="color:#64748b">

                            ${
                              comment.created_time
                                ? escapeHTML(
                                    new Date(
                                      comment.created_time
                                    ).toLocaleString()
                                  )
                                : ""
                            }

                          </small>

                          <form
                            data-reply-form
                            data-comment-id="${escapeHTML(comment.id)}"
                            data-post-id="${escapeHTML(post.id)}"
                            style="margin-top:12px"
                          >

                            <textarea
                              rows="2"
                              placeholder="Write a reply..."
                              required
                              style="
                                width:100%;
                                box-sizing:border-box;
                                padding:10px;
                                border:1px solid #ddd;
                                border-radius:8px;
                              "
                            ></textarea>

                            <button
                              type="submit"
                              style="
                                margin-top:8px;
                                background:#155eef;
                                color:white;
                                padding:9px 15px;
                                border:0;
                                border-radius:8px;
                              "
                            >
                              Send Reply
                            </button>

                          </form>

                        </div>

                      `).join("")

              }

            </div>

          </article>

        `;

      }).join("")
    }

  `;

}


// ==========================================
// SEND COMMENT REPLY
// ==========================================

async function sendCommentReply(form) {

  const commentId = form.dataset.commentId;

  const postId = form.dataset.postId;

  const input = form.querySelector("textarea");

  const button = form.querySelector("button");

  const message = input.value.trim();

  if (!message) {

    alert("Please write a reply first.");

    return;

  }

  button.disabled = true;

  button.textContent = "Sending...";

  try {

    await apiRequest(
      "/api/comments/reply",
      {

        method: "POST",

        body: JSON.stringify({

          commentId,

          message

        })

      }
    );

    alert("Reply sent successfully.");

    input.value = "";

    await loadCommentsForPost(postId);

    if (currentPage === "comments") {
      renderCommentsPage();
    }

  } catch (error) {

    alert(
      "Reply failed: " + error.message
    );

    button.disabled = false;

    button.textContent = "Send Reply";

  }

}


// ==========================================
// PAGE NAVIGATION
// ==========================================

function showPage(page) {

  currentPage = page;

  const module = setupModuleView();

  const title = $("pageTitle");

  if (title) {

    title.textContent =
      page.charAt(0).toUpperCase() +
      page.slice(1);

  }

  // Active sidebar item

  document.querySelectorAll(".nav").forEach(button => {

    button.classList.toggle(
      "active",
      button.dataset.page === page
    );

  });

  $("sidebar")?.classList.remove("open");

  const banner = document.querySelector(
    ".connect-banner:not(#facebookPanel)"
  );

  const dashboardElements = [

    document.querySelector(".welcome"),

    document.querySelector(".stats-grid"),

    document.querySelector(".actions-grid"),

    $("recentPosts"),

    document.querySelector("footer"),

    banner,

    $("facebookPanel"),

    $("liveDashboard")

  ];

  // Hide dashboard content

  dashboardElements.forEach(element => {

    if (element) {
      element.style.display = "none";
    }

  });

  if (module) {
    module.style.display = "none";
  }

  // Dashboard

  if (page === "dashboard") {

    dashboardElements.forEach(element => {

      if (element) {
        element.style.display = "";
      }

    });

    if (banner && sessionId) {
      banner.style.display = "none";
    }

    if (banner && !sessionId) {
      banner.style.display = "flex";
    }

    if ($("facebookPanel")) {
      $("facebookPanel").style.display =
        sessionId ? "block" : "none";
    }

    if ($("liveDashboard")) {
      $("liveDashboard").style.display =
        sessionId ? "block" : "none";
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });

    return;

  }

  // Posts

  if (page === "posts") {

    if ($("recentPosts")) {
      $("recentPosts").style.display = "block";
    }

    renderPosts();

    return;

  }

  // Accounts

  if (page === "accounts") {

    if (banner) {
      banner.style.display =
        sessionId ? "none" : "flex";
    }

    if ($("facebookPanel")) {
      $("facebookPanel").style.display =
        sessionId ? "block" : "none";
    }

    if ($("liveDashboard")) {
      $("liveDashboard").style.display = "none";
    }

    return;

  }

  // Insights

  if (page === "insights") {

    module.style.display = "block";

    loadInsightsModule();

    return;

  }

  // Comments

  if (page === "comments") {

    module.style.display = "block";

    loadCommentsModule();

    return;

  }

  // Other modules

  module.style.display = "block";

  module.innerHTML = `

    <h2>${escapeHTML(title?.textContent || page)}</h2>

    <p>
      This module will be available in a future update.
    </p>

  `;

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

  const count = $("postCount");

  if (count) {
    count.textContent = posts.length;
  }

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
          data-delete="${Number(post.id)}"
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

  $("postModal")?.classList.add("show");

}


function closeModal() {

  $("postModal")?.classList.remove("show");

}


$("createPost")?.addEventListener(
  "click",
  openModal
);


$("closeModal")?.addEventListener(
  "click",
  closeModal
);


$("savePost")?.addEventListener(
  "click",
  () => {

    const text =
      $("postText")?.value.trim() || "";

    const image =
      $("postImage")?.value.trim() || "";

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

    alert("Draft saved successfully.");

  }
);


// ==========================================
// DELETE DRAFT
// ==========================================

$("recentPosts")?.addEventListener(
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

$("menuBtn")?.addEventListener(
  "click",
  () => {

    $("sidebar")?.classList.toggle("open");

  }
);


document.querySelectorAll(".nav").forEach(button => {

  button.addEventListener(
    "click",
    () => {

      showPage(button.dataset.page);

    }
  );

});


// ==========================================
// QUICK ACTIONS
// ==========================================

document.querySelectorAll("[data-action]").forEach(button => {

  button.addEventListener(
    "click",
    () => {

      const action = button.dataset.action;

      if (action === "create") {

        openModal();

      } else if (action === "posts") {

        showPage("posts");

      } else if (action === "insights") {

        showPage("insights");

      } else if (action === "comments") {

        showPage("comments");

      }

    }
  );

});


// ==========================================
// VIEW ALL POSTS
// ==========================================

$("viewAll")?.addEventListener(
  "click",
  () => {

    showPage("posts");

  }
);


// ==========================================
// FACEBOOK LOGIN
// ==========================================

$("connectBtn")?.addEventListener(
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

setupModuleView();

loadFacebookData();

console.log(
  "SOCIAL PAGE MANAGER COMPLETE APPLICATION LOADED"
);
