async function readForumImageFile(file) {
    if (!file) return null;
    if (!["image/png","image/jpeg","image/webp","image/gif"].includes(file.type))
        throw new Error("Upload a PNG, JPEG, WebP or GIF image.");
    if (file.size > 10 * 1024 * 1024) throw new Error("Image must be 10 MB or smaller.");
    return new Promise((resolve,reject)=>{
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Unable to read selected image."));
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(file);
    });
}
/* =========================================================
           CONFIGURATION
           ========================================================= */

        const API_BASE =
            "https://api.yjs-world.net";

        const SITE_VERSION =
            "1.0.0";

        const OWNER_ACCESS_CODE =
            "YJIGuess";

        const OWNER_USERNAME =
            "YeetJeepo";

        const BANNED_AVATAR_URL =
            "https://yeetjeepoofficial.github.io/yjs-world-forum/banned.jpeg";


        /* =========================================================
           STATE
           ========================================================= */

        let members = [];

        let posts = [];

        let postsExpanded = false;

        let currentUser = null;

        let memberToken =
            localStorage.getItem(
                "yjs_world_member_token"
            ) || "";

        let ownerToken =
            localStorage.getItem(
                "yjs_world_owner_token"
            ) || "";


        /* =========================================================
           UPDATE BANNER
           ========================================================= */

        function showUpdateBanner() {

            const banner =
                document.getElementById(
                    "updateBanner"
                );

            if (!banner) {
                return;
            }

            banner.style.display =
                "block";
        }


        function hideUpdateBanner() {

            const banner =
                document.getElementById(
                    "updateBanner"
                );

            if (!banner) {
                return;
            }

            banner.style.display =
                "none";
        }


        function reloadForUpdate() {

            window.location.reload();

        }


        async function checkForUpdates() {

            try {

                const versionURL =
                    new URL(
                        "version.txt",
                        document.baseURI
                    );

                versionURL.searchParams.set(
                    "check",
                    Date.now()
                );

                const response =
                    await fetch(
                        versionURL.href,
                        {
                            cache: "no-store"
                        }
                    );

                if (!response.ok) {
                    return;
                }

                const latestVersion =
                    (
                        await response.text()
                    ).trim();

                if (
                    latestVersion &&
                    latestVersion !== SITE_VERSION
                ) {

                    showUpdateBanner();

                }

            } catch {

                console.log(
                    "Could not check for site updates."
                );

            }

        }


        setTimeout(
            checkForUpdates,
            5000
        );


        setInterval(
            checkForUpdates,
            5 * 60 * 1000
        );


        document.addEventListener(
            "keydown",
            event => {

                const activeElement =
                    document.activeElement;

                const typing =
                    activeElement &&
                    (
                        activeElement.tagName === "INPUT" ||
                        activeElement.tagName === "TEXTAREA" ||
                        activeElement.isContentEditable
                    );

                if (typing) {
                    return;
                }

                if (
                    event.key === "`" ||
                    event.code === "Backquote"
                ) {

                    showUpdateBanner();

                }

            }
        );


        /* =========================================================
           STATUS
           ========================================================= */

        function showStatus(
            element,
            message,
            isError = false
        ) {

            if (!element) {
                return;
            }

            element.textContent =
                message;

            element.className =
                isError
                    ? "status error"
                    : "status";

            element.style.display =
                "block";

        }


        /* =========================================================
           HTML ESCAPING
           ========================================================= */

        function escapeHTML(value) {

            return String(
                value ?? ""
            )
                .replace(
                    /&/g,
                    "&amp;"
                )
                .replace(
                    /</g,
                    "&lt;"
                )
                .replace(
                    />/g,
                    "&gt;"
                )
                .replace(
                    /"/g,
                    "&quot;"
                )
                .replace(
                    /'/g,
                    "&#039;"
                );

        }


        /* =========================================================
           API
           ========================================================= */

        async function api(
            path,
            options = {}
        ) {

            const headers = {

                ...(options.body
                    ? {
                        "Content-Type":
                            "application/json"
                    }
                    : {}),

                ...(options.headers || {})

            };


            let response;

            try {

                response =
                    await fetch(
                        API_BASE + path,
                        {
                            ...options,
                            headers
                        }
                    );

            } catch (error) {

                throw new Error(
                    `Connection failed while requesting ${path}: ${error.message}`
                );

            }


            const data =
                await response
                    .json()
                    .catch(
                        () => ({})
                    );


            if (!response.ok) {

                /*
                 * If the current member has been
                 * kicked/banned, immediately clear
                 * their local login.
                 */
                if (
                    (
                        response.status === 401 ||
                        response.status === 403
                    ) &&
                    memberToken &&
                    !ownerToken
                ) {

                    const moderationError =
                        String(
                            data.error || ""
                        ).toLowerCase();

                    if (
                        moderationError.includes("banned") ||
                        moderationError.includes("suspended") ||
                        moderationError.includes("kicked")
                    ) {

                        memberToken =
                            "";

                        currentUser =
                            null;

                        localStorage.removeItem(
                            "yjs_world_member_token"
                        );

                        updateMemberControls();

                        updateModeratorPanel();

                    }

                }


                throw new Error(
                    `${path} returned ${response.status}: ${data.error || "Request failed."}`
                );

            }


            return data;

        }


        /* =========================================================
           TOKENS
           ========================================================= */

        function memberHeaders() {

            return memberToken
                ? {
                    Authorization:
                        `Bearer ${memberToken}`
                }
                : {};

        }


        function ownerHeaders() {

            return ownerToken
                ? {
                    Authorization:
                        `Bearer ${ownerToken}`
                }
                : {};

        }


        /* =========================================================
           ROLE HELPERS
           ========================================================= */

        function currentRole() {

            if (ownerToken) {
                return "owner";
            }

            if (!currentUser) {
                return "member";
            }

            if (
                currentUser.role
            ) {

                return currentUser.role;

            }

            if (
                currentUser.admin
            ) {

                return "admin";

            }

            return "member";

        }


        function isModerator() {

            const role =
                currentRole();

            return (
                role === "owner" ||
                role === "co-owner" ||
                role === "admin"
            );

        }


        function roleLabel(role) {

            if (role === "owner") {
                return "Owner";
            }

            if (role === "co-owner") {
                return "Co-Owner";
            }

            if (role === "admin") {
                return "Administrator";
            }

            return "Member";

        }

        function customRoleBadges(member) {
    return (member.customRoles || [])
        .filter(role =>
            typeof role.color === "string" &&
            /^#[0-9a-fA-F]{6}$/.test(role.color)
        )
        .map(role => `
            <span
                class="role-badge"
                style="
                    color: ${role.color};
                    border-color: ${role.color};
                    background-color: ${role.color}15;
                "
            >
                ${escapeHTML(role.name)}
            </span>
        `)
        .join(" ");
}

        function roleBadge(member) {

            const role =
                member.role ||
                (
                    member.admin
                        ? "admin"
                        : "member"
                );

            return `
                <span
                    class="role-badge role-${escapeHTML(role.replace("-", ""))}"
                >
                    ${escapeHTML(
                        roleLabel(role)
                    )}
                </span>
                ${customRoleBadges(member)}
            `;

        }


        function postRoleBadge(
            post,
            member
        ) {

            if (
                member &&
                (
                    member.role === "owner" ||
                    member.role === "co-owner" ||
                    member.role === "admin" ||
                    member.admin
                )
            ) {
                return roleBadge(member);
            }

            if (
                post &&
                post.author &&
                post.author.toLowerCase() ===
                    OWNER_USERNAME.toLowerCase()
            ) {
                return `
                    <span
                        class="role-badge role-owner"
                    >
                        Owner
                    </span>
                `;
            }

            return member
                ? roleBadge(member)
                : `
                    <span
                        class="role-badge role-member"
                    >
                        Member
                    </span>
                `;

        }


        /* =========================================================
           MEMBERS
           ========================================================= */

        async function loadMembers() {

            members =
                await api(
                    "/api/members"
                );

            renderMembers();

        }


        /* =========================================================
           POSTS
           ========================================================= */

        async function loadPosts() {

            posts =
                await api(
                    "/api/posts"
                );

            renderPosts();

        }


        /* =========================================================
           PROFILE
           ========================================================= */

        function profileURL(memberId) {

            return `profile.html?id=${encodeURIComponent(
                memberId
            )}`;

        }


        function renderUserLookupResults(
            matches
        ) {

            const results =
                document.getElementById(
                    "userLookupResults"
                );

            if (!results) {
                return;
            }

            if (!matches.length) {

                results.innerHTML =
                    '<div class="small">No users found.</div>';

                return;

            }

            results.innerHTML =
                matches
                    .map(
                        member => {

                            const image =
                                escapeHTML(
                                    member.image || ""
                                );

                            return `
                                <div class="user-card">

                                    <img
                                        src="${image}"
                                        alt=""
                                    >

                                    <div>

                                        <a
                                            href="${profileURL(member._id)}"
                                        >
                                            ${escapeHTML(
                                                member.username
                                            )}
                                        </a>

                                        <div>
                                            ${roleBadge(member)}
                                        </div>

                                        ${
                                            member.banned
                                                ? `
                                                    <div class="moderation-badge">
                                                        BANNED
                                                    </div>
                                                `
                                                : member.kickedUntil
                                                    ? `
                                                        <div class="moderation-badge">
                                                            KICKED
                                                        </div>
                                                    `
                                                    : ""
                                        }

                                    </div>

                                </div>
                            `;

                        }
                    )
                    .join("");

        }


        /* =========================================================
           MEMBER LOGIN RESTORATION
           ========================================================= */

        async function restoreMemberLogin() {

            if (!memberToken) {

                updateMemberControls();
                updateModeratorPanel();

                return;

            }


            try {

                currentUser =
                    await api(
                        "/api/me",
                        {
                            headers:
                                memberHeaders()
                        }
                    );

            } catch {

                memberToken =
                    "";

                currentUser =
                    null;

                localStorage.removeItem(
                    "yjs_world_member_token"
                );

            }


            updateMemberControls();
            updateModeratorPanel();

        }


        /* =========================================================
           MEMBER CONTROLS
           ========================================================= */

        function updateMemberControls() {

            const form =
                document.getElementById(
                    "memberLoginForm"
                );

            const controls =
                document.getElementById(
                    "memberControls"
                );

            const welcome =
                document.getElementById(
                    "memberWelcome"
                );


            if (
                !form ||
                !controls ||
                !welcome
            ) {

                return;

            }


            if (currentUser) {

                form.style.display =
                    "none";

                controls.style.display =
                    "block";

                welcome.textContent =
                    `✓ Logged in as ${currentUser.username}`;

            } else {

                form.style.display =
                    "block";

                controls.style.display =
                    "none";

                welcome.textContent =
                    "";

            }

        }


        /* =========================================================
           MODERATOR PANEL VISIBILITY
           ========================================================= */

        function updateModeratorPanel() {
            updateNoticeTools();

            const panel =
                document.getElementById(
                    "admin"
                );

            const ownerTools =
                document.getElementById(
                    "ownerRoleTools"
                );


            if (!panel) {
                return;
            }


            if (
                isModerator()
            ) {

                panel.style.display =
                    "block";

            } else {

                panel.style.display =
                    "none";

            }


            if (ownerTools) {

                ownerTools.style.display =
                    currentRole() === "owner"
                        ? "block"
                        : "none";

            }


            if (
                isModerator()
            ) {

                renderMembers();

            }

        }


        /* =========================================================
           RENDER MEMBERS
           ========================================================= */

        function renderMembers() {

            const list =
                document.getElementById(
                    "memberList"
                );

            const adminList =
                document.getElementById(
                    "adminMemberList"
                );

            const onlineCount =
                document.getElementById(
                    "onlineCount"
                );


            /*
             * Public member list.
             *
             * members.html has its own rendering,
             * so this remains null-safe.
             */
            if (list) {

                if (
                    members.length === 0
                ) {

                    list.innerHTML =
                        '<div class="small">No members have joined yet.</div>';

                } else {

                    list.innerHTML =
                        members
                            .map(
                                member => {

                                    const image =
                                        escapeHTML(
                                            member.image || ""
                                        );

                                    return `

                                        <div class="user-card">

                                            <img
                                                src="${image}"
                                                alt=""
                                            >

                                            <div>

                                                <a
                                                    href="${profileURL(member._id)}"
                                                >
                                                    ${escapeHTML(
                                                        member.username
                                                    )}
                                                </a>

                                                <div>
                                                    ${roleBadge(member)}
                                                </div>

                                                ${
                                                    member.banned
                                                        ? `
                                                            <div class="moderation-badge">
                                                                BANNED
                                                            </div>
                                                        `
                                                        : member.kickedUntil
                                                            ? `
                                                                <div class="moderation-badge">
                                                                    KICKED
                                                                </div>
                                                            `
                                                            : ""
                                                }

                                            </div>

                                        </div>

                                    `;

                                }
                            )
                            .join("");

                }

            }


            if (
                adminList &&
                isModerator()
            ) {

                if (
                    members.length === 0
                ) {

                    adminList.innerHTML =
                        '<div class="small">No members to moderate.</div>';

                } else {

                    adminList.innerHTML =
                        members
                            .map(
                                member =>
                                    renderModeratorMember(
                                        member
                                    )
                            )
                            .join("");

                }

            } else if (adminList) {

                adminList.innerHTML =
                    "";

            }


            if (onlineCount) {

                onlineCount.textContent =
                    `${members.length} member${
                        members.length === 1
                            ? ""
                            : "s"
                    } registered`;

            }

        }


        /* =========================================================
           MODERATOR MEMBER ROW
           ========================================================= */

        function renderModeratorMember(
            member
        ) {

            const myRole =
                currentRole();

            const targetRole =
                member.role ||
                (
                    member.admin
                        ? "admin"
                        : "member"
                );


            const isSelf =
                currentUser &&
                currentUser._id ===
                    member._id;


            const canManageTarget =
                myRole === "owner"
                    ? !isSelf
                    : myRole === "co-owner"
                        ? (
                            !isSelf &&
                            targetRole !== "co-owner"
                        )
                        : (
                            !isSelf &&
                            targetRole === "member"
                        );


            const image =
                escapeHTML(
                    member.image || ""
                );


            let roleControls =
                "";


            if (
                myRole === "owner" &&
                !isSelf
            ) {

                roleControls = `

                    <div class="moderation-row">

                        ${
                            targetRole === "co-owner"
                                ? `
                                    <button
                                        type="button"
                                        class="warning"
                                        data-moderation-action="removeCoOwner" data-member-id="${escapeHTML(member._id)}"
                                    >
                                        Remove Co-Owner
                                    </button>
                                `
                                : `
                                    <button
                                        type="button"
                                        class="warning"
                                        data-moderation-action="makeCoOwner" data-member-id="${escapeHTML(member._id)}"
                                    >
                                        Make Co-Owner
                                    </button>
                                `
                        }


                        ${
                            targetRole === "admin"
                                ? `
                                    <button
                                        type="button"
                                        data-moderation-action="removeAdmin" data-member-id="${escapeHTML(member._id)}"
                                    >
                                        Remove Admin
                                    </button>
                                `
                                : targetRole === "co-owner"
                                    ? ""
                                    : `
                                        <button
                                            type="button"
                                            data-moderation-action="makeAdmin" data-member-id="${escapeHTML(member._id)}"
                                        >
                                            Make Admin
                                        </button>
                                    `
                        }

                    </div>

                `;

            }


            let moderationControls =
                "";


            if (
                canManageTarget
            ) {

                if (
                    member.banned
                ) {

                    moderationControls = `

                        <div class="moderation-row">

                            <strong>
                                Permanently Banned
                            </strong>

                            <br>

                            <button
                                type="button"
                                class="success"
                                data-moderation-action="unbanMember" data-member-id="${escapeHTML(member._id)}"
                            >
                                Unban / Restore
                            </button>

                        </div>

                    `;

                } else if (
                    member.kickedUntil
                ) {

                    moderationControls = `

                        <div class="moderation-row">

                            <strong>
                                Temporarily Kicked
                            </strong>

                            <br>

                            <span class="small">
                                Until:
                                ${escapeHTML(
                                    new Date(
                                        member.kickedUntil
                                    ).toLocaleString()
                                )}
                            </span>

                            <br>

                            <button
                                type="button"
                                class="success"
                                data-moderation-action="unbanMember" data-member-id="${escapeHTML(member._id)}"
                            >
                                End Kick
                            </button>

                            <button
                                type="button"
                                class="danger"
                                data-moderation-action="banMember" data-member-id="${escapeHTML(member._id)}"
                            >
                                Ban Permanently
                            </button>

                        </div>

                    `;

                } else {

                    moderationControls = `

                        <div class="moderation-row">

                            <label>
                                <strong>
                                    Kick for:
                                </strong>
                            </label>

                            <select
                                id="kickDuration-${escapeHTML(member._id)}"
                            >

                                <option value="10">
                                    10 minutes
                                </option>

                                <option value="30">
                                    30 minutes
                                </option>

                                <option value="60">
                                    1 hour
                                </option>

                                <option value="360">
                                    6 hours
                                </option>

                                <option value="1440">
                                    1 day
                                </option>

                                <option value="10080">
                                    7 days
                                </option>

                            </select>


                            <button
                                type="button"
                                class="warning"
                                data-moderation-action="kickMember" data-member-id="${escapeHTML(member._id)}"
                            >
                                Kick
                            </button>


                            <button
                                type="button"
                                class="danger"
                                data-moderation-action="banMember" data-member-id="${escapeHTML(member._id)}"
                            >
                                Ban Permanently
                            </button>
                            
                        </div>

                    `;

                }

            } else if (
                isSelf
            ) {

                moderationControls = `
                    <div class="moderation-row">
                        <span class="small">
                            This is your account.
                        </span>
                    </div>
                `;

            } else {

                moderationControls = `
                    <div class="moderation-row">
                        <span class="small">
                            You cannot moderate this account.
                        </span>
                    </div>
                `;

            }


            return `

                <div class="admin-user">

                    <img
                        src="${image}"
                        alt=""
                    >


                    <div>

                        <strong>
                            ${escapeHTML(
                                member.username
                            )}
                        </strong>

                        <br>

                        ${roleBadge(member)}

                        ${
                            member.banned
                                ? `
                                    <div class="moderation-badge">
                                        BANNED
                                    </div>
                                `
                                : member.kickedUntil
                                    ? `
                                        <div class="moderation-badge">
                                            KICKED
                                        </div>
                                    `
                                    : ""
                        }


                        <div class="small">
                            Member since:
                            ${member.created
                                ? escapeHTML(
                                    new Date(
                                        member.created
                                    ).toLocaleDateString()
                                )
                                : "Unknown"}
                        </div>

                    </div>


                    <div class="admin-actions">

                        ${roleControls}

                        ${moderationControls}

                    </div>

                </div>

            `;

        }


        /* =========================================================
           POSTS
           ========================================================= */


        let activeNotice = null;
        const noticeEl = id => document.getElementById(id);
        function updateNoticeTools() {
            const allowed = ["owner", "co-owner"].includes(currentRole());
            noticeEl("noticeTools").style.display = allowed ? "block" : "none";
            if (!allowed) noticeEl("noticeForm").style.display = "none";
        }
        function renderNotice(notice) {
            activeNotice = notice;
            noticeEl("noticeTitle").textContent = notice.title;
            noticeEl("noticeText").textContent = notice.text;
            noticeEl("home").style.display = notice.visible ? "" : "none";
        }
        async function loadNotice() {
            try { renderNotice(await api("/api/notice", { cache: "no-store" })); }
            catch (error) {
                if (!activeNotice) noticeEl("noticeText").textContent = "Notice temporarily unavailable.";
                console.warn("Notice refresh failed:", error);
            }
        }
        noticeEl("editNotice").addEventListener("click", async () => {
            await loadNotice();
            if (!activeNotice) return showStatus(noticeEl("noticeStatus"), "Could not load notice.", true);
            noticeEl("noticeTitleInput").value = activeNotice.title;
            noticeEl("noticeTextInput").value = activeNotice.text;
            noticeEl("noticeVisible").checked = activeNotice.visible;
            noticeEl("noticeForm").style.display = "block";
        });
        noticeEl("cancelNotice").addEventListener("click", () => { noticeEl("noticeForm").style.display = "none"; });
        noticeEl("noticeForm").addEventListener("submit", async event => {
            event.preventDefault();
            const button = noticeEl("saveNotice");
            if (button.disabled) return;
            button.disabled = true;
            try {
                const notice = await api("/api/notice", {
                    method: "PATCH", headers: ownerToken ? ownerHeaders() : memberHeaders(),
                    body: JSON.stringify({ title: noticeEl("noticeTitleInput").value,
                        text: noticeEl("noticeTextInput").value, visible: noticeEl("noticeVisible").checked })
                });
                renderNotice(notice);
                noticeEl("noticeForm").style.display = "none";
                showStatus(noticeEl("noticeStatus"), "Notice saved!");
            } catch (error) { showStatus(noticeEl("noticeStatus"), error.message, true); }
            finally { button.disabled = false; }
        });

        let postRefreshTimer = null;

const postEvents = new EventSource(
    API_BASE + "/api/events"
);

function schedulePostRefresh() {
    clearTimeout(postRefreshTimer);

    postRefreshTimer = setTimeout(async () => {
        try {
            await loadPosts();
        } catch (error) {
            console.error("Post refresh failed:", error);
        }
    }, 1000);
}

postEvents.addEventListener(
    "posts-updated",
    schedulePostRefresh
);

postEvents.addEventListener(
    "open",
    schedulePostRefresh
);

postEvents.addEventListener("notice-updated", loadNotice);
postEvents.addEventListener("open", loadNotice);

postEvents.onerror = () => {
    console.warn("Live post connection interrupted.");
};
        
        function renderPosts() {

            const list =
                document.getElementById(
                    "postList"
                );

            const sortSelect =
                document.getElementById(
                    "postSort"
                );

            const controls =
                document.getElementById(
                    "postListControls"
                );

            const readMoreButton =
                document.getElementById(
                    "readMorePosts"
                );

            const readLessButton =
                document.getElementById(
                    "readLessPosts"
                );


            if (!list) {
                return;
            }


            if (
                posts.length === 0
            ) {

                list.innerHTML =
                    '<div class="small">No posts yet.</div>';

                list.classList.remove(
                    "post-list-collapsed"
                );

                if (controls) {
                    controls.style.display =
                        "none";
                }

                return;

            }


            const sortOrder =
                sortSelect
                    ? sortSelect.value
                    : "newest";


            const sortedPosts =
                posts
                    .slice()
                    .sort(
                        (a, b) => {

                            const dateA =
                                new Date(
                                    a.created
                                ).getTime();

                            const dateB =
                                new Date(
                                    b.created
                                ).getTime();


                            if (
                                sortOrder ===
                                "oldest"
                            ) {

                                return (
                                    dateA -
                                    dateB
                                );

                            }


                            return (
                                dateB -
                                dateA
                            );

                        }
                    );


            list.innerHTML =
                sortedPosts
                    .map(
                        post => {

                            const member =
                                members.find(
                                    m =>
                                        m._id ===
                                        post.authorId
                                );


                            const authorContent =
                                escapeHTML(
                                    post.author
                                );


                            const authorAvatar =
                                member &&
                                member.image
                                    ? `
                                        <img
                                            src="${escapeHTML(
                                                member.image
                                            )}"
                                            alt=""
                                        >
                                    `
                                    : "";


                            const authorBlock =
                                post.authorId
                                    ? `
                                        <a
                                            href="${profileURL(
                                                post.authorId
                                            )}"
                                        >

                                            ${authorAvatar}

                                            <br>

                                            <strong>
                                                ${authorContent}
                                            </strong>

                                            <div>
                                                ${postRoleBadge(
                                                    post,
                                                    member
                                                )}
                                            </div>

                                        </a>
                                    `
                                    : `
                                        ${authorAvatar}

                                        <br>

                                        <strong>
                                            ${authorContent}
                                        </strong>

                                        <div>
                                            ${postRoleBadge(
                                                post,
                                                member
                                            )}
                                        </div>
                                    `;


                            return `

                                <div class="post">

                                    <div class="post-header">

                                        ${post.title ? escapeHTML(post.title) : ""}

                                        <span class="small">
                                            — ${escapeHTML(
                                                post.date
                                            )}
                                        </span>

                                    </div>


                                    <div class="post-content">

                                        <div class="post-user">

                                            ${authorBlock}

                                        </div>


                                        <div class="post-body">${escapeHTML((post.text || "").trimStart())}${/^[a-f0-9]{24}$/i.test(post.imageId || "") ? `
                                            <div class="attached-image">
                                                <img loading="lazy" alt="Image attached to message" src="${API_BASE}/api/post-images/${post.imageId}">
                                            </div>` : ""}</div>


                                            ${
                                                ownerToken
                                                    ? `
                                                        <div class="post-actions">

                                                            <button
                                                                type="button"
                                                                class="post-action-button edit-post"
                                                                data-post-id="${escapeHTML(post._id)}"
                                                            >
                                                                Edit Post
                                                            </button>

                                                            <button
                                                                type="button"
                                                                class="post-action-button delete-post"
                                                                data-post-id="${escapeHTML(post._id)}"
                                                            >
                                                                Delete Post
                                                            </button>

                                                        </div>
                                                    `
                                                    : ""
                                            }

                                        </div>

                                    </div>

                                </div>

                            `;

                        }
                    )
                    .join("");


            if (postsExpanded) {

                list.classList.remove(
                    "post-list-collapsed"
                );

            } else {

                list.classList.add(
                    "post-list-collapsed"
                );

            }


            if (controls) {
                controls.style.display =
                    "block";
            }

            if (readMoreButton) {
                readMoreButton.style.display =
                    postsExpanded
                        ? "none"
                        : "inline-block";
            }

            if (readLessButton) {
                readLessButton.style.display =
                    postsExpanded
                        ? "inline-block"
                        : "none";
            }

        }


        function setPostsExpanded(
            expanded
        ) {

            postsExpanded =
                expanded;

            renderPosts();

        }




        document
            .getElementById(
                "postSort"
            )
            .addEventListener(
                "change",
                () => {

                    renderPosts();

                }
            );


        document
            .getElementById(
                "readMorePosts"
            )
            .addEventListener(
                "click",
                () => {

                    setPostsExpanded(
                        true
                    );

                }
            );


        document
            .getElementById(
                "readLessPosts"
            )
            .addEventListener(
                "click",
                () => {

                    setPostsExpanded(
                        false
                    );

                }
            );


        /* =========================================================
           IMAGE READER
           ========================================================= */

        function readImage(file) {

            return new Promise(
                (
                    resolve,
                    reject
                ) => {

                    const reader =
                        new FileReader();


                    reader.onload =
                        () => {

                            resolve(
                                reader.result
                            );

                        };


                    reader.onerror =
                        () => {

                            reject(
                                new Error(
                                    "Could not read image."
                                )
                            );

                        };


                    reader.readAsDataURL(
                        file
                    );

                }
            );

        }


        /* =========================================================
           REGISTER
           ========================================================= */

        document
            .getElementById(
                "signupForm"
            )
            .addEventListener(
                "submit",
                async event => {

                    event.preventDefault();


                    const username =
                        document
                            .getElementById(
                                "username"
                            )
                            .value
                            .trim();


                    const password =
                        document
                            .getElementById(
                                "signupPassword"
                            )
                            .value;


                    const imageFile =
                        document
                            .getElementById(
                                "profileImage"
                            )
                            .files[0];


                    const status =
                        document.getElementById(
                            "signupStatus"
                        );


                    if (
                        !username ||
                        !password ||
                        !imageFile
                    ) {

                        showStatus(
                            status,
                            "Please enter a username, password, and choose an image.",
                            true
                        );

                        return;

                    }


                    try {

                        const image =
                            await readImage(
                                imageFile
                            );


                        const result =
                            await api(
                                "/api/register",
                                {
                                    method: "POST",

                                    body:
                                        JSON.stringify({
                                            username,
                                            password,
                                            image
                                        })
                                }
                            );


                        memberToken =
                            result.token;


                        currentUser =
                            result.member;


                        localStorage.setItem(
                            "yjs_world_member_token",
                            memberToken
                        );


                        document
                            .getElementById(
                                "signupForm"
                            )
                            .reset();


                        showStatus(
                            status,
                            "Welcome to YJ's World? Your account has been created!"
                        );


                        updateMemberControls();

                        updateModeratorPanel();

                        await loadMembers();

                    } catch (error) {

                        showStatus(
                            status,
                            error.message,
                            true
                        );

                    }

                }
            );


        /* =========================================================
           MEMBER LOGIN
           ========================================================= */

        document
            .getElementById(
                "memberLoginForm"
            )
            .addEventListener(
                "submit",
                async event => {

                    event.preventDefault();


                    const username =
                        document
                            .getElementById(
                                "loginUsername"
                            )
                            .value
                            .trim();


                    const password =
                        document
                            .getElementById(
                                "loginPassword"
                            )
                            .value;


                    const status =
                        document.getElementById(
                            "memberLoginStatus"
                        );


                    try {

                        const result =
                            await api(
                                "/api/login",
                                {
                                    method: "POST",

                                    body:
                                        JSON.stringify({
                                            username,
                                            password
                                        })
                                }
                            );


                        memberToken =
                            result.token;


                        currentUser =
                            result.member;


                        localStorage.setItem(
                            "yjs_world_member_token",
                            memberToken
                        );


                        document
                            .getElementById(
                                "memberLoginForm"
                            )
                            .reset();


                        showStatus(
                            status,
                            `Welcome back, ${currentUser.username}!`
                        );


                        updateMemberControls();

                        updateModeratorPanel();


                        await loadMembers();

                        await loadPosts();

                    } catch (error) {

                        showStatus(
                            status,
                            error.message,
                            true
                        );

                    }

                }
            );


        /* =========================================================
           MEMBER LOGOUT
           ========================================================= */

        document
            .getElementById(
                "memberLogout"
            )
            .addEventListener(
                "click",
                () => {

                    memberToken =
                        "";

                    currentUser =
                        null;


                    localStorage.removeItem(
                        "yjs_world_member_token"
                    );


                    updateMemberControls();

                    updateModeratorPanel();

                }
            );


        /* =========================================================
           OWNER ACCESS CODE
           ========================================================= */

        document
            .getElementById(
                "ownerAccessButton"
            )
            .addEventListener(
                "click",
                () => {

                    const code =
                        document
                            .getElementById(
                                "ownerAccessCode"
                            )
                            .value;


                    const status =
                        document.getElementById(
                            "ownerStatus"
                        );


                    if (
                        code ===
                        OWNER_ACCESS_CODE
                    ) {

                        document
                            .getElementById(
                                "ownerLoginGate"
                            )
                            .style.display =
                            "none";


                        document
                            .getElementById(
                                "ownerLoginArea"
                            )
                            .style.display =
                            "block";


                        status.style.display =
                            "none";

                    } else {

                        showStatus(
                            status,
                            "Incorrect owner access code.",
                            true
                        );

                    }

                }
            );


        document
            .getElementById(
                "ownerAccessCode"
            )
            .addEventListener(
                "keydown",
                event => {

                    if (
                        event.key ===
                        "Enter"
                    ) {

                        event.preventDefault();

                        document
                            .getElementById(
                                "ownerAccessButton"
                            )
                            .click();

                    }

                }
            );


        /* =========================================================
           OWNER LOGIN
           ========================================================= */

        document
            .getElementById(
                "ownerLoginForm"
            )
            .addEventListener(
                "submit",
                async event => {

                    event.preventDefault();


                    const username =
                        document
                            .getElementById(
                                "ownerUsername"
                            )
                            .value
                            .trim();


                    const password =
                        document
                            .getElementById(
                                "ownerPassword"
                            )
                            .value;


                    const status =
                        document.getElementById(
                            "ownerStatus"
                        );


                    try {

                        const result =
                            await api(
                                "/api/owner/login",
                                {
                                    method: "POST",

                                    body:
                                        JSON.stringify({
                                            username,
                                            password
                                        })
                                }
                            );


                        ownerToken =
                            result.token;


                        localStorage.setItem(
                            "yjs_world_owner_token",
                            ownerToken
                        );


                        showStatus(
                            status,
                            "Welcome back, Owner!"
                        );


                        document
                            .getElementById(
                                "ownerControls"
                            )
                            .style.display =
                            "block";


                        document
                            .getElementById(
                                "ownerLoginForm"
                            )
                            .style.display =
                            "none";


                        document
                            .getElementById(
                                "ownerLoginGate"
                            )
                            .style.display =
                            "none";


                        updateModeratorPanel();

                        renderPosts();

                        renderMembers();

                    } catch (error) {

                        showStatus(
                            status,
                            error.message,
                            true
                        );

                    }

                }
            );


        /* =========================================================
           OWNER LOGOUT
           ========================================================= */

        document
            .getElementById(
                "ownerLogout"
            )
            .addEventListener(
                "click",
                () => {

                    ownerToken =
                        "";


                    localStorage.removeItem(
                        "yjs_world_owner_token"
                    );


                    document
                        .getElementById(
                            "ownerLoginForm"
                        )
                        .reset();


                    document
                        .getElementById(
                            "ownerLoginArea"
                        )
                        .style.display =
                        "none";


                    document
                        .getElementById(
                            "ownerControls"
                        )
                        .style.display =
                        "none";


                    document
                        .getElementById(
                            "ownerLoginGate"
                        )
                        .style.display =
                        "block";


                    document
                        .getElementById(
                            "ownerAccessCode"
                        )
                        .value =
                        "";


                    document
                        .getElementById(
                            "ownerStatus"
                        )
                        .style.display =
                        "none";


                    const userLookup =
                        document.getElementById(
                            "userLookup"
                        );

                    const userLookupResults =
                        document.getElementById(
                            "userLookupResults"
                        );

                    if (userLookup) {
                        userLookup.value = "";
                    }

                    if (userLookupResults) {
                        userLookupResults.innerHTML = "";
                    }


                    updateModeratorPanel();

                    renderMembers();

                    renderPosts();

                }
            );


        /* =========================================================
           OWNER TOKEN RESTORATION
           ========================================================= */

        async function restoreOwnerLogin() {

            if (!ownerToken) {

                updateModeratorPanel();

                return;

            }


            try {

                await api(
                    "/api/owner/me",
                    {
                        headers:
                            ownerHeaders()
                    }
                );


                document
                    .getElementById(
                        "ownerLoginGate"
                    )
                    .style.display =
                    "none";


                document
                    .getElementById(
                        "ownerLoginArea"
                    )
                    .style.display =
                    "none";


                document
                    .getElementById(
                        "ownerControls"
                    )
                    .style.display =
                    "block";


                updateModeratorPanel();

            } catch {

                ownerToken =
                    "";

                localStorage.removeItem(
                    "yjs_world_owner_token"
                );

                updateModeratorPanel();

            }

        }


        /* =========================================================
           CREATE POST
           ========================================================= */

        document
            .getElementById(
                "postForm"
            )
            .addEventListener(
                "submit",
                async event => {

                    event.preventDefault();


                    const title =
                        document
                            .getElementById(
                                "postTitle"
                            )
                            .value
                            .trim();


                    const text =
                        document
                            .getElementById(
                                "postText"
                            )
                            .value
                            .trim();


                    const status =
                        document.getElementById(
                            "postStatus"
                        );


                    if (
                        !memberToken &&
                        !ownerToken
                    ) {

                        showStatus(
                            status,
                            "Please log in before posting.",
                            true
                        );

                        return;

                    }


                    const imageFile = document.getElementById("postImage").files[0];
                    if (!text && !imageFile) {
                        showStatus(status, "Enter a message or attach an image.", true);
                        return;
                    }


                    const headers =
                        ownerToken
                            ? ownerHeaders()
                            : memberHeaders();


                    try {

                        const image = await readForumImageFile(imageFile);
                        await api(
                            "/api/posts",
                            {
                                method: "POST",

                                headers,

                                body:
                                    JSON.stringify({
                                        title,
                                        text,
                                        image
                                    })
                            }
                        );


                        await loadPosts();


                        document
                            .getElementById(
                                "postTitle"
                            )
                            .value =
                            "";


                        document
                            .getElementById(
                                "postText"
                            )
                            .value =
                            "";


                        document.getElementById("postImage").value = "";
                        showStatus(
                            status,
                            "Your message has been posted!"
                        );

                    } catch (error) {

                        showStatus(
                            status,
                            error.message,
                            true
                        );

                    }

                }
            );


        /* =========================================================
           EDIT POST
           ========================================================= */

        document.addEventListener(
            "click",
            async event => {

                const button =
                    event.target.closest(
                        ".edit-post"
                    );


                if (!button) {
                    return;
                }


                if (!ownerToken) {

                    alert(
                        "Owner login required."
                    );

                    return;

                }


                const postId =
                    button.dataset.postId;


                const post =
                    posts.find(
                        item =>
                            item._id ===
                            postId
                    );


                if (!post) {

                    alert(
                        "Could not find that post."
                    );

                    return;

                }


                const newTitle =
                    prompt(
                        "Edit the topic:",
                        post.title
                    );


                if (
                    newTitle ===
                    null
                ) {

                    return;

                }


                const cleanTitle =
                    newTitle.trim();


                if (cleanTitle.length > 80) { alert("Topic must be at most 80 characters."); return; }


                const newText =
                    prompt(
                        "Edit the message:",
                        post.text
                    );


                if (
                    newText ===
                    null
                ) {

                    return;

                }


                const cleanText =
                    newText.trim();


                if (!cleanText) {

                    alert(
                        "The message cannot be empty."
                    );

                    return;

                }


                try {

                    await api(
                        `/api/posts/${postId}`,
                        {
                            method: "PATCH",

                            headers:
                                ownerHeaders(),

                            body:
                                JSON.stringify({
                                    title:
                                        cleanTitle,
                                    text:
                                        cleanText
                                })
                        }
                    );


                    await loadPosts();

                } catch (error) {

                    alert(
                        error.message
                    );

                }

            }
        );


        /* =========================================================
           DELETE POST
           ========================================================= */

        document.addEventListener(
            "click",
            async event => {

                const button =
                    event.target.closest(
                        ".delete-post"
                    );


                if (!button) {
                    return;
                }


                if (!ownerToken) {

                    alert(
                        "Owner login required."
                    );

                    return;

                }


                const postId =
                    button.dataset.postId;


                if (
                    !confirm(
                        "Delete this post?"
                    )
                ) {

                    return;

                }


                try {

                    await api(
                        `/api/posts/${postId}`,
                        {
                            method: "DELETE",

                            headers:
                                ownerHeaders()
                        }
                    );


                    await loadPosts();

                } catch (error) {

                    alert(
                        error.message
                    );

                }

            }
        );


        /* =========================================================
           USER LOOKUP
           ========================================================= */

        document
            .getElementById(
                "lookupUser"
            )
            .addEventListener(
                "click",
                () => {

                    if (
                        currentRole() !==
                        "owner"
                    ) {

                        return;

                    }


                    const input =
                        document.getElementById(
                            "userLookup"
                        );

                    const query =
                        input
                            ? input.value
                                .trim()
                                .toLowerCase()
                            : "";


                    if (!query) {

                        renderUserLookupResults(
                            []
                        );

                        return;

                    }


                    const matches =
                        members.filter(
                            member =>
                                String(
                                    member.username ||
                                    ""
                                )
                                    .toLowerCase()
                                    .includes(query)
                        );


                    renderUserLookupResults(
                        matches
                    );

                }
            );


        document
            .getElementById(
                "userLookup"
            )
            .addEventListener(
                "keydown",
                event => {

                    if (
                        event.key ===
                        "Enter"
                    ) {

                        event.preventDefault();

                        document
                            .getElementById(
                                "lookupUser"
                            )
                            .click();

                    }

                }
            );


        /* =========================================================
           MAKE ADMIN
           ========================================================= */

        async function makeAdmin(id) {

            if (
                currentRole() !==
                "owner"
            ) {

                return;

            }


            try {

                await api(
                    `/api/admin/members/${id}/admin`,
                    {
                        method: "POST",

                        headers:
                            ownerHeaders(),

                        body:
                            JSON.stringify({
                                isAdmin: true
                            })
                    }
                );


                await loadMembers();

            } catch (error) {

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    error.message,
                    true
                );

            }

        }


        /* =========================================================
           REMOVE ADMIN
           ========================================================= */

        async function removeAdmin(id) {

    if (
        currentRole() !==
        "owner"
    ) {
        return;
    }

    try {

        await api(
            `/api/admin/members/${id}/admin`,
            {
                method: "DELETE",

                headers:
                    ownerHeaders()
            }
        );

        await loadMembers();

        showStatus(
            document.getElementById(
                "adminStatus"
            ),
            "Administrator role removed."
        );

    } catch (error) {

        showStatus(
            document.getElementById(
                "adminStatus"
            ),
            error.message,
            true
        );

    }

}

        /* =========================================================
           MAKE CO-OWNER
           ========================================================= */

        async function makeCoOwner(id) {

            if (
                currentRole() !==
                "owner"
            ) {

                return;

            }


            const member =
                members.find(
                    item =>
                        item._id === id
                );


            if (!member) {
                return;
            }


            if (
                !confirm(
                    `Make ${member.username} the Co-Owner?`
                )
            ) {

                return;

            }


            try {

                await api(
                    `/api/owner/members/${id}/co-owner`,
                    {
                        method: "PUT",

                        headers:
                            ownerHeaders()
                    }
                );


                await loadMembers();

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    `${member.username} is now Co-Owner.`
                );

            } catch (error) {

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    error.message,
                    true
                );

            }

        }


        /* =========================================================
           REMOVE CO-OWNER
           ========================================================= */

        async function removeCoOwner(id) {

            if (
                currentRole() !==
                "owner"
            ) {

                return;

            }


            const member =
                members.find(
                    item =>
                        item._id === id
                );


            if (!member) {
                return;
            }


            if (
                !confirm(
                    `Remove Co-Owner status from ${member.username}?`
                )
            ) {

                return;

            }


            try {

                await api(
                    `/api/owner/members/${id}/co-owner`,
                    {
                        method: "DELETE",

                        headers:
                            ownerHeaders()
                    }
                );


                await loadMembers();

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    `${member.username} is no longer Co-Owner.`
                );

            } catch (error) {

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    error.message,
                    true
                );

            }

        }


        /* =========================================================
           KICK MEMBER
           ========================================================= */

        async function kickMember(id) {

            if (
                !isModerator()
            ) {

                return;

            }


            const select =
                document.getElementById(
                    `kickDuration-${id}`
                );


            const durationMinutes =
                select
                    ? Number(
                        select.value
                    )
                    : 60;


            const member =
                members.find(
                    item =>
                        item._id === id
                );


            if (!member) {
                return;
            }


            if (
                !confirm(
                    `Kick ${member.username} for the selected amount of time?`
                )
            ) {

                return;

            }


            try {

                await api(
                    `/api/moderation/members/${id}/kick`,
                    {
                        method: "POST",

                        headers:
                            currentRole() === "owner"
                                ? ownerHeaders()
                                : memberHeaders(),

                        body:
    JSON.stringify({
        minutes: durationMinutes
    })
                    }
                );


                await loadMembers();

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    `${member.username} has been kicked.`
                );

            } catch (error) {

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    error.message,
                    true
                );

            }

        }


        /* =========================================================
           BAN MEMBER
           ========================================================= */

        async function banMember(id) {

            if (
                !isModerator()
            ) {

                return;

            }


            const member =
                members.find(
                    item =>
                        item._id === id
                );


            if (!member) {
                return;
            }


            if (
                !confirm(
                    `Permanently ban ${member.username}?`
                )
            ) {

                return;

            }


            try {

                await api(
                    `/api/moderation/members/${id}/ban`,
                    {
                        method: "POST",

                        headers:
                            currentRole() === "owner"
                                ? ownerHeaders()
                                : memberHeaders()
                    }
                );


                await loadMembers();

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    `${member.username} has been permanently banned.`
                );

            } catch (error) {

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    error.message,
                    true
                );

            }

        }


        /* =========================================================
           UNBAN / END KICK
           ========================================================= */

        async function unbanMember(id) {

            if (
                !isModerator()
            ) {

                return;

            }


            const member =
                members.find(
                    item =>
                        item._id === id
                );


            if (!member) {
                return;
            }


            try {

                await api(
                    `/api/moderation/members/${id}/unban`,
                    {
                        method: "POST",

                        headers:
                            currentRole() === "owner"
                                ? ownerHeaders()
                                : memberHeaders()
                    }
                );


                await loadMembers();

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    `${member.username} can use their account again.`
                );

            } catch (error) {

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    error.message,
                    true
                );

            }

        }


        /* =========================================================
           REMOVE MEMBER
           ========================================================= */

        async function removeMember(id) {

            if (
                currentRole() !==
                "owner"
            ) {

                return;

            }


            const member =
                members.find(
                    item =>
                        item._id === id
                );


            if (!member) {
                return;
            }


            if (
                !confirm(
                    `Permanently delete ${member.username}'s account and posts?`
                )
            ) {

                return;

            }


            try {

                await api(
                    `/api/admin/members/${id}`,
                    {
                        method: "DELETE",

                        headers:
                            ownerHeaders()
                    }
                );


                if (
                    currentUser &&
                    currentUser._id === id
                ) {

                    memberToken =
                        "";

                    currentUser =
                        null;


                    localStorage.removeItem(
                        "yjs_world_member_token"
                    );


                    updateMemberControls();

                    updateModeratorPanel();

                }


                await loadMembers();

                await loadPosts();

            } catch (error) {

                showStatus(
                    document.getElementById(
                        "adminStatus"
                    ),
                    error.message,
                    true
                );

            }

        }


        /* =========================================================
           START PAGE
           ========================================================= */

        async function startPage() {

            try {

                await loadMembers();

            } catch (error) {

                console.log(
                    "Could not load members:",
                    error
                );

            }


            try {

                await loadPosts();

            } catch (error) {

                const postList =
                    document.getElementById(
                        "postList"
                    );


                if (postList) {

                    postList.innerHTML =
                        `<div class="small">Could not load posts: ${escapeHTML(
                            error.message
                        )}</div>`;

                }

            }


            await restoreMemberLogin();

            await restoreOwnerLogin();

            updateMemberControls();

            updateModeratorPanel();

            renderMembers();

            renderPosts();

        }


        /* =========================================================
           START
           ========================================================= */

        document.getElementById("reloadUpdateButton").addEventListener("click", reloadForUpdate);
        document.getElementById("hideUpdateButton").addEventListener("click", hideUpdateBanner);
        document.getElementById("adminMemberList").addEventListener("click", event => {
            const button = event.target.closest("button[data-moderation-action]");
            if (!button || !isModerator()) return;
            const id = button.dataset.memberId;
            if (!/^[a-f0-9]{24}$/i.test(id)) return;
            const actions = { makeAdmin, removeAdmin, makeCoOwner, removeCoOwner, kickMember, banMember, unbanMember };
            if (Object.prototype.hasOwnProperty.call(actions, button.dataset.moderationAction)) {
                actions[button.dataset.moderationAction](id);
            }
        });
        loadNotice();
        startPage();
