/*
     * YJ's World profile page
     *
     * Expected URL:
     *
     * profile.html?id=MEMBER_ID
     */

    const API_BASE =
        "https://api.yjs-world.net";


    /*
     * Stored authentication tokens.
     */

    let memberToken =
        localStorage.getItem(
            "yjs_world_member_token"
        ) || "";

    const ownerToken =
        localStorage.getItem(
            "yjs_world_owner_token"
        ) || "";


    /*
     * The member currently being displayed.
     */

    let profileMember = null;


    /*
     * Current authenticated user's information.
     */

    let currentAuth = null;


    /*
     * Escape text before inserting it into HTML.
     */

    function escapeHTML(value) {

        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");

    }


    /*
     * API helper.
     */

    async function api(
        path,
        options = {}
    ) {

        const response =
            await fetch(
                `${API_BASE}${path}`,
                {
                    ...options,

                    headers: {
                        "Content-Type":
                            "application/json",

                        ...(options.headers || {})
                    }
                }
            );


        let data = null;


        try {

            data =
                await response.json();

        } catch {

            data = null;

        }


        if (!response.ok) {

            throw new Error(
                data &&
                data.error
                    ? data.error
                    : `Request failed with status ${response.status}.`
            );

        }


        return data;

    }


    /*
     * Get the member ID from:
     *
     * profile.html?id=...
     */

    function getMemberId() {

        const params =
            new URLSearchParams(
                window.location.search
            );


        return (
            params.get("id") ||
            ""
        ).trim();

    }


    /*
     * Return the authentication header.
     */

    function authHeaders() {

        const token =
            ownerToken ||
            memberToken;


        if (!token) {
            return {};
        }


        return {
            Authorization:
                `Bearer ${token}`
        };

    }


    /*
     * Determine the logged-in user's role.
     */

    async function loadCurrentAuth() {

        currentAuth = null;


        /*
         * OWNER
         */

        if (ownerToken) {

            try {

                await api(
                    "/api/owner/me",
                    {
                        headers: {
                            Authorization:
                                `Bearer ${ownerToken}`
                        }
                    }
                );


                currentAuth = {
                    type: "owner",
                    role: "owner",
                    member: null
                };


                return currentAuth;

            } catch (error) {

                console.warn(
                    "Owner authentication check failed:",
                    error
                );

            }

        }


        /*
         * MEMBER
         */

        if (memberToken) {

            try {

                const data =
                    await api(
                        "/api/me",
                        {
                            headers: {
                                Authorization:
                                    `Bearer ${memberToken}`
                            }
                        }
                    );


                const member =
                    data.member ||
                    data;


                currentAuth = {
                    type: "member",

                    role:
                        member.role ||
                        (
                            member.admin
                                ? "admin"
                                : "member"
                        ),

                    member
                };


                return currentAuth;

            } catch (error) {

                console.warn(
                    "Member authentication check failed:",
                    error
                );

            }

        }


        return null;

    }


    /*
     * Get the role of a member.
     */

    function getMemberRole(member) {

        if (!member) {
            return "member";
        }


        if (member.role) {
            return member.role;
        }


        /*
         * Backwards compatibility with
         * older accounts using admin: true.
         */

        if (member.admin) {
            return "admin";
        }


        return "member";

    }


    /*
     * Determine whether the logged-in user
     * is allowed to moderate this profile.
     */

    function canModerateTarget(target) {

        if (!currentAuth || !target) {
            return false;
        }


        /*
         * Nobody can moderate themselves.
         */

        if (
            currentAuth.member &&
            currentAuth.member._id &&
            target._id &&
            String(
                currentAuth.member._id
            ) === String(
                target._id
            )
        ) {

            return false;

        }


        const actorRole =
            currentAuth.role ||
            "member";


        const targetRole =
            getMemberRole(target);


        /*
         * Only moderators can moderate.
         */

        if (
            actorRole !== "owner" &&
            actorRole !== "co-owner" &&
            actorRole !== "admin"
        ) {

            return false;

        }


        /*
         * Nobody can moderate the Owner.
         */

        if (
            targetRole === "owner"
        ) {

            return false;

        }


        /*
         * Only the Owner can moderate
         * the Co-Owner.
         */

        if (
            targetRole === "co-owner" &&
            actorRole !== "owner"
        ) {

            return false;

        }


        /*
         * Admins can only moderate
         * ordinary members.
         */

        if (
            actorRole === "admin" &&
            targetRole !== "member"
        ) {

            return false;

        }


        return true;

    }


    /*
     * BUILD MODERATION CONTROLS
     *
     * This was the missing function that
     * caused:
     *
     * "buildModerationControls is not defined"
     */

    function renderCustomRoleBadges(member) {
        return (Array.isArray(member.customRoles) ? member.customRoles : [])
            .filter(role => role && typeof role.color === "string" &&
                /^#[0-9a-f]{6}$/i.test(role.color))
            .map(role => `
                <span class="custom-role-badge"
                    style="color:${role.color};border-color:${role.color};background:${role.color}15;">
                    ${escapeHTML(role.name)}
                </span>
            `).join("");
    }

    function canManageCustomRoles(member) {
        return canModerateTarget(member) &&
            (currentAuth.role === "owner" || currentAuth.role === "co-owner");
    }

    function buildCustomRoleControls(member) {
        if (!canManageCustomRoles(member)) return "";

        return `
            <div class="custom-role-controls">
                <strong>Custom Roles</strong>
                ${(Array.isArray(member.customRoles) ? member.customRoles : [])
                    .filter(role => role && typeof role.id === "string" && /^[a-f0-9]{24}$/i.test(role.id))
                    .map(role => `
                        <div>
                            ${escapeHTML(role.name)}
                            <button type="button" class="profile-moderation-button danger"
                                data-profile-action="remove-role" data-role-id="${escapeHTML(role.id)}">Remove</button>
                        </div>
                    `).join("")}
                <details>
                    <summary>Add Custom Role</summary>
                    <input type="color" id="customRoleColor" value="#3366cc" aria-label="Role color">
                    <input type="text" id="customRoleName" maxlength="32" placeholder="Role name" aria-label="Role name">
                    <button type="button" class="profile-moderation-button"
                        data-profile-action="add-role">Add</button>
                </details>
            </div>
        `;
    }

    async function changeCustomRole(roleId) {
        if (!canManageCustomRoles(profileMember)) return;
        const token = currentAuth.type === "owner" ? ownerToken : memberToken;
        if (!token) return;
        let endpoint = `/api/members/${encodeURIComponent(profileMember._id)}/custom-roles`;
        const options = {
            method: roleId ? "DELETE" : "POST",
            headers: { Authorization: `Bearer ${token}` }
        };
        if (roleId) {
            if (!confirm("Remove this custom role?")) return;
            endpoint += `/${encodeURIComponent(roleId)}`;
        } else {
            const name = document.getElementById("customRoleName").value.trim();
            const color = document.getElementById("customRoleColor").value;
            if (!name || name.length > 32) {
                alert("Enter a role name of 1–32 characters.");
                return;
            }
            options.body = JSON.stringify({ name, color });
        }
        try {
            await api(endpoint, options);
            await loadProfile();
        } catch (error) {
            alert(error.message);
        }
    }

    function isOwnProfile(member) {
        return currentAuth?.type === "member" && member &&
            String(currentAuth.member._id) === String(member._id);
    }

    function buildUsernameControls(member) {
        const own = isOwnProfile(member);
        if (!own && !canModerateTarget(member)) return "";
        return `
            <div class="profile-moderation">
                <details>
                    <summary style="cursor:pointer;font-weight:bold;">${own ? "Change Username" : "Rename Member"}</summary>
                    <form id="renameForm" >
                        <p class="small">1–24 characters. Your username is also your login name.</p>
                        <label for="newUsername">New username</label>
                        <input type="text" id="newUsername" maxlength="24" required value="${escapeHTML(member.username)}">
                        ${own ? '<label for="renamePassword">Current password</label><input type="password" id="renamePassword" autocomplete="current-password" required>' : ''}
                        <button type="submit" id="saveUsername" class="profile-moderation-button">Save Username</button>
                    </form>
                </details>
            </div>`;
    }

    async function changeUsername(event) {
        event.preventDefault();
        const own = isOwnProfile(profileMember);
        if (!own && !canModerateTarget(profileMember)) return;
        const username = document.getElementById("newUsername").value.trim();
        if (!username || username.length > 24) return alert("Enter a username of 1–24 characters.");
        const button = document.getElementById("saveUsername");
        if (button.disabled) return;
        if (!own && !confirm(`Rename ${profileMember.username} to ${username}?`)) return;
        const token = currentAuth.type === "owner" ? ownerToken : memberToken;
        const body = { username };
        if (own) body.password = document.getElementById("renamePassword").value;
        button.disabled = true;
        try {
            const result = await api(own ? "/api/me/username" : `/api/moderation/members/${encodeURIComponent(profileMember._id)}/username`, {
                method: "PATCH", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body)
            });
            if (own && result.token) {
                memberToken = result.token;
                localStorage.setItem("yjs_world_member_token", memberToken);
            }
            await loadProfile();
            alert("Username updated!");
        } catch (error) {
            alert(error.message);
        } finally {
            button.disabled = false;
        }
    }

    function canChangeAvatar(member) {
        if (!currentAuth || !member || member.banned ||
            (member.kickedUntil && new Date(member.kickedUntil).getTime() > Date.now())) return false;
        return (currentAuth.member && String(currentAuth.member._id) === String(member._id)) ||
            canModerateTarget(member);
    }

    function buildAvatarControls(member) {
        if (!canChangeAvatar(member)) return "";
        return `
            <div class="profile-moderation">
                <details>
                    <summary style="cursor:pointer;font-weight:bold;">Change Profile Picture</summary>
                    <p class="small">Up to 10 MB. Static images are compressed automatically. GIFs must be at most 2 MB and 512 × 512.</p>
                    <input type="file" id="newAvatar" accept="image/png,image/jpeg,image/webp,image/gif" style="max-width:100%;" aria-label="New profile picture">
                    <button type="button" id="saveAvatar" class="profile-moderation-button" >Save Profile Picture</button>
                </details>
            </div>
        `;
    }

    function readAvatarFile(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("Unable to read image."));
            reader.readAsDataURL(blob);
        });
    }

    async function compressAvatar(file) {
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = () => reject(new Error("Unable to decode image."));
                img.src = url;
            });
            if (file.type === "image/gif") {
                if (file.size > 2 * 1024 * 1024 || img.naturalWidth > 512 || img.naturalHeight > 512) {
                    throw new Error("GIFs must be at most 2 MB and 512 × 512 pixels to preserve animation.");
                }
                return await readAvatarFile(file);
            }
            const scale = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
            for (const quality of [0.85, 0.7, 0.5]) {
                const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", quality));
                if (blob && blob.size <= 1024 * 1024) return await readAvatarFile(blob);
            }
            throw new Error("Unable to compress image below 1 MB.");
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    async function changeAvatar() {
        if (!canChangeAvatar(profileMember)) return;
        const file = document.getElementById("newAvatar")?.files[0];
        if (!file) return alert("Please select an image.");
        if (file.size > 10 * 1024 * 1024) return alert("Maximum upload size is 10 MB.");
        if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) return alert("Unsupported image format.");
        const button = document.getElementById("saveAvatar");
        const id = profileMember._id;
        const token = currentAuth.type === "owner" ? ownerToken : memberToken;
        if (!token || button.disabled) return;
        button.disabled = true;
        button.textContent = "Saving...";
        try {
            const image = await compressAvatar(file);
            await api(`/api/members/${encodeURIComponent(id)}/avatar`, {
                method: "PATCH",
                headers: { Authorization: `Bearer ${token}` },
                body: JSON.stringify({ image })
            });
            await loadProfile();
            alert("Profile picture updated!");
        } catch (error) {
            alert(error.message);
        } finally {
            button.disabled = false;
            button.textContent = "Save Profile Picture";
        }
    }

    function buildModerationControls(member) {

        /*
         * No authenticated moderator =
         * no controls.
         */

        if (!currentAuth) {
            return "";
        }


        /*
         * Check whether the current user
         * may moderate this target.
         */

        if (
            !canModerateTarget(member)
        ) {

            return "";

        }


        const actorRole =
            currentAuth.role ||
            "member";


        const targetRole =
            getMemberRole(member);


        let buttons = "";


        /*
         * KICK
         *
         * Owner, Co-Owner and Admin can
         * kick anyone they are allowed
         * to target.
         */

        buttons += `
            <button
                type="button"
                class="profile-moderation-button"
                data-profile-action="kick"
            >
                Kick Member
            </button>
        `;


        /*
         * BAN
         *
         * Owner, Co-Owner and Admin can
         * ban anyone they are allowed
         * to target.
         */

        buttons += `
            <button
                type="button"
                class="profile-moderation-button danger"
                data-profile-action="ban"
            >
                Ban Member
            </button>
        `;


        /*
         * MAKE ADMIN
         *
         * Only Owner and Co-Owner.
         *
         * Only ordinary members may
         * be promoted.
         */

        if (
            (
                actorRole === "owner" ||
                actorRole === "co-owner"
            ) &&
            targetRole === "member"
        ) {

            buttons += `
                <button
                    type="button"
                    class="profile-moderation-button admin-action"
                    data-profile-action="make-admin"
                >
                    Make Admin
                </button>
            `;

        }


        /*
         * REMOVE ADMIN
         *
         * Only Owner and Co-Owner.
         *
         * Only administrators can have
         * this control.
         */

        if (
            (
                actorRole === "owner" ||
                actorRole === "co-owner"
            ) &&
            targetRole === "admin"
        ) {

            buttons += `
                <button
                    type="button"
                    class="profile-moderation-button admin-action"
                    data-profile-action="remove-admin"
                >
                    Remove Admin
                </button>
            `;

        }


        if (
            (actorRole === "owner" || actorRole === "co-owner") &&
            targetRole !== "co-owner"
        ) {
            buttons += `
                <button type="button" class="profile-moderation-button danger"
                    data-profile-action="delete-member">Delete Profile</button>
            `;
        }

        /*
         * If there somehow are no buttons,
         * don't display an empty box.
         */

        if (!buttons.trim()) {
            return "";
        }


        return `
            <div class="profile-moderation">

                <div class="profile-moderation-title">
                    Moderation Controls
                </div>

                <div class="profile-moderation-buttons">

                    ${buttons}

                </div>

                ${buildCustomRoleControls(member)}

            </div>
        `;

    }


    /*
     * Perform a moderation action.
     */

    async function moderateMember(action) {

        const member =
            profileMember;


        if (
            !member ||
            !member._id
        ) {

            alert(
                "No member was selected."
            );

            return;

        }


        if (
            !canModerateTarget(member)
        ) {

            alert(
                "You are not allowed to moderate this member."
            );

            return;

        }


        const token =
            ownerToken ||
            memberToken;


        if (!token) {

            alert(
                "You must be logged in to moderate members."
            );

            return;

        }


        let endpoint = "";
        let method = "POST";
        let body = undefined;


        if (action === "delete-member") {
            if (!["owner","co-owner"].includes(currentAuth.role) ||
                getMemberRole(member) === "co-owner" ||
                isOwnProfile(member)) {
                alert("You cannot delete this member account.");
                return;
            }
            const confirmation = prompt(
                `Permanently delete ${member.username} and their account data?\n\nThis cannot be undone. Type their exact username:`
            );
            if (confirmation === null) return;
            if (confirmation !== member.username) {
                alert("Username did not match. Nothing was deleted.");
                return;
            }
            method = "DELETE";
            endpoint = `/api/admin/members/${encodeURIComponent(member._id)}`;
            body = JSON.stringify({confirmUsername:confirmation});
        } else if (
            action === "kick"
        ) {

            const duration =
                prompt(
                    "Kick duration in minutes:\n\n" +
                    "10 = 10 minutes\n" +
                    "30 = 30 minutes\n" +
                    "60 = 1 hour\n" +
                    "360 = 6 hours\n" +
                    "1440 = 1 day\n" +
                    "10080 = 7 days",
                    "10"
                );


            if (
                duration === null
            ) {

                return;

            }


            const minutes =
                Number(duration);


            const allowedDurations = [
                10,
                30,
                60,
                360,
                1440,
                10080
            ];


            if (
                !allowedDurations.includes(
                    minutes
                )
            ) {

                alert(
                    "Invalid kick duration."
                );

                return;

            }


            const confirmed =
                confirm(
                    `Kick ${member.username} for ${minutes} minutes?`
                );


            if (!confirmed) {
                return;
            }


            endpoint =
                `/api/moderation/members/${encodeURIComponent(member._id)}/kick`;


            body =
                JSON.stringify({
                    minutes
                });

        }


        /*
         * BAN
         */

        else if (
            action === "ban"
        ) {

            const confirmed =
                confirm(
                    `Permanently ban ${member.username}?`
                );


            if (!confirmed) {
                return;
            }


            endpoint =
                `/api/moderation/members/${encodeURIComponent(member._id)}/ban`;

        }


        /*
         * MAKE ADMIN
         */

        else if (
            action === "make-admin"
        ) {

            if (
                currentAuth.role !== "owner" &&
                currentAuth.role !== "co-owner"
            ) {

                alert(
                    "Only the Owner or Co-Owner can make members administrators."
                );

                return;

            }


            if (
                getMemberRole(member) !== "member"
            ) {

                alert(
                    "Only regular members can be made administrators."
                );

                return;

            }


            const confirmed =
                confirm(
                    `Make ${member.username} a site administrator?`
                );


            if (!confirmed) {
                return;
            }


            endpoint =
                `/api/admin/members/${encodeURIComponent(member._id)}/admin`;

        }


        /*
         * REMOVE ADMIN
         */

        else if (
            action === "remove-admin"
        ) {

            if (
                currentAuth.role !== "owner" &&
                currentAuth.role !== "co-owner"
            ) {

                alert(
                    "Only the Owner or Co-Owner can remove administrators."
                );

                return;

            }


            if (
                getMemberRole(member) !== "admin"
            ) {

                alert(
                    "This member is not an administrator."
                );

                return;

            }


            const confirmed =
                confirm(
                    `Remove Administrator privileges from ${member.username}?`
                );


            if (!confirmed) {
                return;
            }


            endpoint =
                `/api/admin/members/${encodeURIComponent(member._id)}/admin`;


            method = "DELETE";

        }


        else {

            return;

        }


        try {

            const response =
                await fetch(
                    `${API_BASE}${endpoint}`,
                    {
                        method,

                        headers: {
                            "Content-Type":
                                "application/json",

                            Authorization:
                                `Bearer ${token}`
                        },

                        ...(body
                            ? {
                                body
                            }
                            : {})
                    }
                );


            let data = null;


            try {

                data =
                    await response.json();

            } catch {

                data = null;

            }


            if (!response.ok) {

                throw new Error(
                    data &&
                    data.error
                        ? data.error
                        : `Request failed with status ${response.status}.`
                );

            }


            if (
                action === "kick"
            ) {

                alert(
                    `${member.username} has been kicked.`
                );

            }

            else if (
                action === "ban"
            ) {

                alert(
                    `${member.username} has been permanently banned.`
                );

            }

            else if (
                action === "make-admin"
            ) {

                alert(
                    `${member.username} is now an Administrator.`
                );

            }

            else if (
                action === "remove-admin"
            ) {

                alert(
                    `${member.username} is no longer an Administrator.`
                );

            }


            /*
             * Reload the profile so the
             * updated role/state appears.
             */

            if (action === "delete-member") {
                alert(`${member.username}'s profile has been deleted.`);
                window.location.assign("members.html");
                return;
            }
            await loadProfile();

        } catch (error) {

            console.error(
                "Moderation error:",
                error
            );


            alert(
                error.message ||
                "Unable to complete moderation action."
            );

        }

    }


    /*
     * Format member registration date.
     */

    function formatMemberDate(value) {

        if (!value) {
            return "Unknown";
        }


        const date =
            new Date(value);


        if (
            Number.isNaN(
                date.getTime()
            )
        ) {

            return String(value);

        }


        return date.toLocaleDateString(
            "en-US",
            {
                year: "numeric",
                month: "long",
                day: "numeric"
            }
        );

    }


    /*
     * Format post date.
     */

    function formatPostDate(post) {

        if (post.date) {
            return post.date;
        }


        if (post.created) {

            const date =
                new Date(
                    post.created
                );


            if (
                !Number.isNaN(
                    date.getTime()
                )
            ) {

                return date.toLocaleDateString(
                    "en-US"
                );

            }

        }


        return "";

    }


    /*
     * Render the member profile.
     */

    async function renderProfile(member) {

        const area =
            document.getElementById(
                "profileArea"
            );


        if (!member) {

            area.innerHTML = `
                <div class="error">
                    Sorry, that member could not be found.
                </div>
            `;

            return;

        }


        /*
         * Save the current profile member.
         */

        profileMember =
            member;


        /*
         * Determine who is logged in.
         *
         * If authentication fails, the
         * public profile still loads.
         */

        await loadCurrentAuth();


        /*
         * Build moderation controls.
         *
         * This function now exists and
         * cannot produce the previous
         * "buildModerationControls is not defined"
         * error.
         */

        const moderationControls =
            buildModerationControls(
                member
            );


        /*
         * Profile image.
         */

        const image =
            member.image
                ? `
                    <img
                        class="profile-image"
                        src="${escapeHTML(member.image)}"
                        alt="${escapeHTML(member.username)}'s profile image"
                        data-profile-avatar="true"
                    >

                    <div
                        class="profile-image-placeholder"
                        style="display:none;"
                    >
                        No image
                    </div>
                `
                : `
                    <div class="profile-image-placeholder">
                        No image
                    </div>
                `;


        /*
         * Role badge.
         */

        let roleBadge = "";


        if (
            member.role === "co-owner"
        ) {

            roleBadge = `
                <div class="co-owner-badge">
                    ★ CO-OWNER ★
                </div>
            `;

        }

        else if (
            member.role === "admin" ||
            member.admin
        ) {

            roleBadge = `
                <div class="admin-badge">
                    ★ SITE ADMIN ★
                </div>
            `;

        }

        else {

            roleBadge = `
                <div class="member-badge">
                    ★ MEMBER ★
                </div>
            `;

        }


        /*
         * Profile HTML.
         */

        area.innerHTML = `

            <div class="profile-card">

                <div class="profile-image-container">

                    ${image}

                </div>


                <div class="profile-info">

                    <h2 class="username">
                        ${escapeHTML(member.username)}
                    </h2>

                    ${roleBadge}
                    ${renderCustomRoleBadges(member)}


                    <table class="info-table">

                        <tr>

                            <td>
                                Username
                            </td>

                            <td>
                                ${escapeHTML(
                                    member.username
                                )}
                            </td>

                        </tr>


                        <tr>

                            <td>
                                Member Since
                            </td>

                            <td>
                                ${escapeHTML(
                                    formatMemberDate(
                                        member.created
                                    )
                                )}
                            </td>

                        </tr>


                        <tr>

                            <td>
                                Status
                            </td>

                            <td>

                                ${
                                    member.role === "co-owner"
                                        ? "Co-Owner"
                                        : member.role === "admin" ||
                                          member.admin
                                            ? "Site Administrator"
                                            : "Registered Member"
                                }

                            </td>

                        </tr>

                    </table>


                    ${currentAuth?.type === "member" && !isOwnProfile(member)
                        ? `<p><a class="back-button" href="messages.html?with=${encodeURIComponent(member._id)}">Send Message</a></p>`
                        : ""}
                    ${currentAuth?.type === "member" && !isOwnProfile(member)
                        ? `<p><a class="back-button" href="reports.html?user=${encodeURIComponent(member.username)}">Report Member</a></p>`
                        : ""}
                    <div class="profile-social" style="margin:12px 0;padding:10px;border:1px solid #999;background:#f6f6f6;">
                        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                            <button type="button" class="profile-moderation-button" id="profileLikeButton" hidden>Like</button>
                            <span id="profileLikeCount" aria-label="Profile likes">0</span>
                            <span style="margin-left:8px;">Buddies: <strong id="profileBuddyCount">0</strong></span>
                        </div>
                        <div id="profileBuddyActions" style="margin-top:8px;"></div>
                        <div id="profileSocialStatus" role="status" style="margin-top:6px;"></div>
                        <p><a href="buddies.html">My Buddies &amp; Requests</a></p>
                    </div>
                    ${buildAvatarControls(member)}
                    ${buildUsernameControls(member)}
                    ${moderationControls}

                </div>

            </div>

        `;


        document.title =
            `${member.username} - YJ's World`;
        await loadProfileSocial(member);

    }



    async function loadProfileSocial(member) {
        const area=document.getElementById("profileBuddyActions");
        const like=document.getElementById("profileLikeButton");
        const status=document.getElementById("profileSocialStatus");
        if(!area||!like)return;
        try{
            const data=await api("/api/social/"+encodeURIComponent(member._id),{
                headers:memberToken?{Authorization:"Bearer "+memberToken}:{}
            });
            document.getElementById("profileLikeCount").textContent=String(data.likes);
            document.getElementById("profileBuddyCount").textContent=String(data.buddyCount);
            like.hidden=!data.canInteract;
            like.textContent=data.liked?"Unlike":"Like";
            area.replaceChildren();
            if(!data.canInteract){status.textContent="";return}
            const actions={
                none:[["Add Buddy","buddy-request"]],
                outgoing:[["Cancel Request","buddy-remove"]],
                incoming:[["Accept Buddy Request","buddy-accept"],["Decline","buddy-remove"]],
                buddies:[["Remove Buddy","buddy-remove"]]
            };
            for(const [title,action] of (actions[data.buddyStatus]||[])){
                const b=document.createElement("button");
                b.type="button";b.className="profile-moderation-button";
                b.dataset.socialAction=action;b.textContent=title;
                area.append(b);
            }
            status.textContent=data.buddyStatus==="outgoing"?"Buddy request awaiting approval.":
                data.buddyStatus==="buddies"?"You are buddies.":"";
        }catch(e){status.textContent="Social features unavailable: "+e.message}
    }
    async function updateProfileSocial(action,button) {
        if(!profileMember||!memberToken)return;
        button.disabled=true;
        const status=document.getElementById("profileSocialStatus");
        const id=encodeURIComponent(profileMember._id);
        try{
            const routes={
                like:["/api/social/"+id+"/like","POST"],
                "buddy-request":["/api/buddies/"+id+"/request","POST"],
                "buddy-accept":["/api/buddies/"+id+"/accept","POST"],
                "buddy-remove":["/api/buddies/"+id,"DELETE"]
            };
            if(!routes[action])return;
            const [path,method]=routes[action];
            await api(path,{method,headers:{Authorization:"Bearer "+memberToken}});
            await loadProfileSocial(profileMember);
        }catch(e){status.textContent=e.message}
        finally{button.disabled=false}
    }

    /*
     * Render posts made by this member.
     */

    function renderPosts(
        member,
        allPosts
    ) {

        const area =
            document.getElementById(
                "postsArea"
            );


        if (!member) {

            area.innerHTML =
                '<div class="empty">No posts to display.</div>';

            return;

        }


        const memberId =
            String(member._id);


        const memberPosts =
            Array.isArray(allPosts)
                ? allPosts
                    .filter(
                        post =>
                            post.authorId &&
                            String(
                                post.authorId
                            ) === memberId
                    )
                    .sort(
                        (a, b) => {

                            const dateA =
                                new Date(
                                    a.created || 0
                                ).getTime();


                            const dateB =
                                new Date(
                                    b.created || 0
                                ).getTime();


                            return dateB - dateA;

                        }
                    )
                : [];


        if (
            memberPosts.length === 0
        ) {

            area.innerHTML = `
                <div class="empty">

                    ${escapeHTML(
                        member.username
                    )}

                    hasn't made any posts yet.

                </div>
            `;

            return;

        }


        area.innerHTML =
            memberPosts
                .map(
                    post => `

                        <div class="post">

                            <div class="post-header">

                                ${escapeHTML(
                                    post.title ||
                                    "Untitled Post"
                                )}

                                <span class="post-date">

                                    ${escapeHTML(
                                        formatPostDate(
                                            post
                                        )
                                    )}

                                </span>

                            </div>


                            <div class="post-body">

                                <div class="post-text">

                                    ${escapeHTML(
                                        post.text ||
                                        ""
                                    )}

                                </div>

                            </div>

                        </div>

                    `
                )
                .join("");

    }


    /*
     * Load the profile and posts.
     */

    async function loadProfile() {

        const profileArea =
            document.getElementById(
                "profileArea"
            );


        const postsArea =
            document.getElementById(
                "postsArea"
            );


        const memberId =
            getMemberId();


        if (!memberId) {

            profileArea.innerHTML = `
                <div class="error">

                    No member ID was provided.

                    <br><br>

                    Please return to the

                    <a href="members.html">
                        members page
                    </a>

                    and choose a member.

                </div>
            `;


            postsArea.innerHTML = `
                <div class="empty">
                    No member was selected.
                </div>
            `;


            return;

        }


        try {

            /*
             * Public API routes.
             */

            const [
                members,
                posts
            ] =
                await Promise.all([
                    api("/api/members"),
                    api("/api/posts")
                ]);


            const member =
                Array.isArray(members)
                    ? members.find(
                        item =>
                            String(item._id) ===
                            String(memberId)
                    )
                    : null;


            if (!member) {

                profileArea.innerHTML = `
                    <div class="error">

                        Member not found.

                        <br><br>

                        The member may have been
                        deleted or the profile URL
                        may be incorrect.

                    </div>
                `;


                postsArea.innerHTML = `
                    <div class="empty">
                        No posts to display.
                    </div>
                `;


                return;

            }


            profileMember=member;
            await renderProfile(
                member
            );


            renderPosts(
                member,
                posts
            );


        } catch (error) {

            console.error(
                "Profile loading error:",
                error
            );


            profileArea.innerHTML = `
                <div class="error">

                    <strong>
                        Unable to load this profile.
                    </strong>

                    <br><br>

                    ${escapeHTML(
                        error.message
                    )}

                    <br><br>

                    Please try refreshing the page.

                </div>
            `;


            postsArea.innerHTML = `
                <div class="empty">
                    The member's posts could not be loaded.
                </div>
            `;

        }

    }


    /*
     * Start the page.
     */

    loadProfile();

document.addEventListener("click", event => {
    const button = event.target.closest("button[data-profile-action]");
    if (!button) return;
    switch (button.dataset.profileAction) {
        case "add-role": changeCustomRole(); break;
        case "remove-role": {
            const id = button.dataset.roleId;
            if (/^[a-f0-9]{24}$/i.test(id || "")) changeCustomRole(id);
            break;
        }
        case "kick": case "ban": case "make-admin": case "remove-admin": case "delete-member":
            moderateMember(button.dataset.profileAction);
            break;
    }
});
document.addEventListener("click", event => {
    if (event.target.closest("button#saveAvatar")) changeAvatar();
});
document.addEventListener("submit", event => {
    if (event.target.id === "renameForm") changeUsername(event);
});
document.addEventListener("error", event => {
    const img = event.target;
    if (!img.matches?.("img[data-profile-avatar]")) return;
    img.style.display = "none";
    if (img.nextElementSibling) img.nextElementSibling.style.display = "flex";
}, true);

document.addEventListener("click",event=>{
    const b=event.target.closest("button[data-social-action],button#profileLikeButton");
    if(b)updateProfileSocial(b.dataset.socialAction||"like",b);
});
