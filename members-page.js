/* =========================================================
           CONFIGURATION
           ========================================================= */

        const API_BASE =
            "https://api.yjs-world.net";


        /* =========================================================
           HTML ESCAPING
           ========================================================= */

        function escapeHTML(value) {

            return String(value)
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

        async function api(path, options = {}) {

            let response;

            try {

                response =
                    await fetch(
                        API_BASE + path,
                        {
                            ...options,
                            headers: {
                                ...(options.body ? {"Content-Type": "application/json"} : {}),
                                ...(options.headers || {})
                            }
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

                throw new Error(
                    `${path} returned ${response.status}: ${data.error || "Request failed."}`
                );

            }

            return data;

        }


        /* =========================================================
           LOAD MEMBERS
           ========================================================= */

        function profileURL(memberId) {

            return `profile.html?id=${encodeURIComponent(
                memberId
            )}`;

        }


        function roleLabel(member) {

            if (member.role === "co-owner") {
                return "Co-Owner";
            }

            if (
                member.role === "admin" ||
                member.isAdmin
            ) {
                return "Administrator";
            }

            return "Member";

        }


        let roleManager = null;
        let roleManagerToken = "";

        async function loadRoleManager() {
            for (const key of ["yjs_world_owner_token", "yjs_world_member_token"]) {
                const token = localStorage.getItem(key);
                if (!token) continue;
                try {
                    const user = await api("/api/me", {
                        headers: { Authorization: `Bearer ${token}` }
                    });
                    if (user.role === "owner" || user.role === "co-owner") {
                        roleManager = user;
                        roleManagerToken = token;
                        return;
                    }
                } catch (error) {
                    console.warn("Session verification failed:", error.message);
                }
            }
        }

        function renderRoleTag(member) {

            return `
                <span class="role-tag">
                    ${escapeHTML(
                        roleLabel(member)
                    )}
                </span>
                ${(Array.isArray(member.customRoles) ? member.customRoles : [])
                    .filter(role => role && typeof role.color === "string" && /^#[0-9a-f]{6}$/i.test(role.color))
                    .map(role => `
                        <span class="role-tag" style="color:${role.color};border-color:${role.color};background:${role.color}15">
                            ${escapeHTML(role.name)}
                        </span>
                    `).join("")}
            `;

        }

        function customRoleControls(member) {
            if (!roleManager) return "";
            const id = member._id;
            if (!/^[a-f0-9]{24}$/i.test(id)) return "";
            if (roleManager.role === "co-owner" &&
                (member.role === "co-owner" || member.role === "owner" ||
                 id === roleManager.member?._id)) return "";

            return `
                <div class="custom-role-controls">
                    ${(Array.isArray(member.customRoles) ? member.customRoles : [])
                        .filter(role => role && /^[a-f0-9]{24}$/i.test(role.id))
                        .map(role => `
                            <div>${escapeHTML(role.name)}
                                <button type="button" data-custom-action="remove" data-member-id="${id}" data-role-id="${escapeHTML(role.id)}">Remove</button>
                            </div>
                        `).join("")}
                    <details>
                        <summary>Add Custom Role</summary>
                        <input type="color" id="roleColor-${id}" value="#3366cc" aria-label="Role color">
                        <input type="text" id="roleName-${id}" placeholder="Role name" maxlength="32" aria-label="Role name">
                        <button type="button" data-custom-action="add" data-member-id="${id}">Add</button>
                    </details>
                </div>
            `;
        }

        async function addCustomRole(id) {
            const name = document.getElementById(`roleName-${id}`).value.trim();
            const color = document.getElementById(`roleColor-${id}`).value;
            if (!name) { alert("Enter a role name."); return; }
            try {
                await api(`/api/members/${id}/custom-roles`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${roleManagerToken}` },
                    body: JSON.stringify({ name, color })
                });
                await loadMembers();
            } catch (error) { alert(error.message); }
        }

        async function removeCustomRole(id, roleId) {
            if (!confirm("Remove this custom role?")) return;
            try {
                await api(`/api/members/${id}/custom-roles/${roleId}`, {
                    method: "DELETE",
                    headers: { Authorization: `Bearer ${roleManagerToken}` }
                });
                await loadMembers();
            } catch (error) { alert(error.message); }
        }


        function renderLookupResults(matches) {

            const results =
                document.getElementById(
                    "memberLookupResults"
                );

            if (!matches.length) {

                results.innerHTML =
                    `<div class="small">
                        No users found.
                    </div>`;

                return;

            }

            results.innerHTML =
                matches
                    .map(
                        member => `
                            <div class="lookup-result">

                                <a
                                    href="${profileURL(member._id)}"
                                >
                                    <strong>
                                        ${escapeHTML(
                                            member.username
                                        )}
                                    </strong>
                                </a>

                                ${renderRoleTag(member)}

                            </div>
                        `
                    )
                    .join("");

        }


        async function loadMembers() {

            const list =
                document.getElementById(
                    "memberList"
                );

            const status =
                document.getElementById(
                    "memberStatus"
                );

            const count =
                document.getElementById(
                    "memberCount"
                );

            try {

                const members =
                    await api(
                        "/api/members"
                    );


                count.textContent =
                    members.length;


                if (members.length === 0) {

                    list.innerHTML = `
                        <div class="small">
                            No members have joined yet.
                        </div>
                    `;

                    return;
                }


                list.innerHTML =
                    members
                        .map(
                            member => `

                                <div class="user-card">

                                    <img
                                        src="${member.image || ""}"
                                        alt=""
                                    >

                                    <div>

                                        <div class="user-name">
                                            <a
                                                href="${profileURL(member._id)}"
                                            >
                                                ${escapeHTML(
                                                    member.username
                                                )}
                                            </a>
                                            ${renderRoleTag(member)}
                                        </div>

                                        <div class="user-role">
                                            Profile page:
                                            <a
                                                href="${profileURL(member._id)}"
                                            >
                                                View Profile
                                            </a>
                                        </div>
                                        ${customRoleControls(member)}

                                    </div>

                                </div>

                            `
                        )
                        .join("");

                renderLookupResults(members);


                document.getElementById(
                    "memberLookup"
                ).dataset.loaded = "true";


                window.yjsWorldMembers =
                    members;


            } catch (error) {

                count.textContent =
                    "—";

                list.innerHTML =
                    `<div class="small">
                        Could not load members.
                    </div>`;

                status.textContent =
                    error.message;

                status.className =
                    "status error";

                status.style.display =
                    "block";

            }

        }


        function runMemberLookup() {

            const input =
                document.getElementById(
                    "memberLookup"
                );

            const query =
                input.value
                    .trim()
                    .toLowerCase();

            const members =
                window.yjsWorldMembers || [];

            if (!query) {

                renderLookupResults(members);

                return;

            }

            const matches =
                members.filter(
                    member =>
                        String(
                            member.username || ""
                        )
                            .toLowerCase()
                            .includes(query)
                );

            renderLookupResults(matches);

        }


        document.getElementById(
            "lookupMember"
        ).addEventListener(
            "click",
            runMemberLookup
        );


        document.getElementById(
            "memberLookup"
        ).addEventListener(
            "keydown",
            event => {

                if (event.key === "Enter") {
                    runMemberLookup();
                }

            }
        );


        /* =========================================================
           START
           ========================================================= */

        async function initializeMembers() {
            await loadRoleManager();
            await loadMembers();
        }

        initializeMembers();

document.addEventListener("click", event => {
    const button = event.target.closest("button[data-custom-action]");
    if (!button) return;
    const memberId = button.dataset.memberId;
    if (!/^[a-f0-9]{24}$/i.test(memberId || "")) return;
    if (button.dataset.customAction === "add") addCustomRole(memberId);
    else if (button.dataset.customAction === "remove") {
        const roleId = button.dataset.roleId;
        if (/^[a-f0-9]{24}$/i.test(roleId || "")) removeCustomRole(memberId, roleId);
    }
});
