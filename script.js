
const $ = (id) => document.getElementById(id);

let posts = [];

try {
  posts = JSON.parse(localStorage.getItem("spm_posts") || "[]");
  if (!Array.isArray(posts)) posts = [];
} catch {
  posts = [];
}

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
      <small>Draft · ${post.date}</small>
      <p>${escapeHTML(post.text)}</p>
      ${post.image ? `<img src="${escapeHTML(post.image)}" alt="Post image" onerror="this.style.display='none'">` : ""}
    </article>
  `).join("");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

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

$("recentPosts").addEventListener("click", event => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;

  if (!confirm("Delete this draft?")) return;

  posts = posts.filter(p => p.id !== Number(button.dataset.delete));
  savePosts();
});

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

document.querySelectorAll("[data-action]").forEach(button => {
  button.addEventListener("click", () => {
    const action = button.dataset.action;

    if (action === "create") openModal();
    else if (action === "posts") {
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


const API_URL = "https://social-page-manager-api.daltiri890.workers.dev";

console.log("SOCIAL MANAGER NEW VERSION LOADED");

$("connectBtn").addEventListener("click", () => {
  window.location.href =
    "https://social-page-manager-api.daltiri890.workers.dev/api/auth/login";
});


renderPosts();
