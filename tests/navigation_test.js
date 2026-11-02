const ejs = require("ejs");
const path = require("path");

const navigationTemplate = path.join(__dirname, "..", "views", "partials", "nav.ejs");

function getAnchorText(html, href) {
    const escapedHref = href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const anchor = html.match(
        new RegExp(`<a\\b[^>]*href="${escapedHref}"[^>]*>([\\s\\S]*?)<\\/a>`)
    );

    return anchor ? anchor[1].replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim() : null;
}

describe("professional notifications navigation", () => {
    async function renderNavigation(unreadCount) {
        return ejs.renderFile(navigationTemplate, {
            session: {
                userId: 7,
                userRole: "professional",
                professionalId: 12,
            },
            unreadCount,
        });
    }

    test("renders an accessible bell without a red dot when there are no unread notifications", async () => {
        const html = await renderNavigation(0);

        expect(html).toContain('href="/professionals/notifications"');
        expect(html).toContain('aria-label="Notifications"');
        expect(html).toContain("<svg");
        expect(html).not.toContain("nav-notification-dot");
        expect(html).not.toMatch(/>\s*Notifications\s*</);
    });

    test("adds a red notification dot and accessible announcement when unread notifications exist", async () => {
        const html = await renderNavigation(3);

        expect(html).toContain('aria-label="Notifications, nouvelles notifications"');
        expect(html).toContain('class="nav-notification-dot"');
        expect(html).toContain('title="Nouvelles notifications"');
    });

    test("links professional profile navigation to the professional profile", async () => {
        const html = await renderNavigation(0);

        expect(getAnchorText(html, "/professionals/12")).toContain("Mon profil");
        expect(getAnchorText(html, "/profile")).toBeNull();
    });

    test("links professionals without a profile to professional profile creation", async () => {
        const html = await ejs.renderFile(navigationTemplate, {
            session: {
                userId: 7,
                userRole: "professional",
                professionalId: null,
            },
            unreadCount: 0,
        });

        expect(getAnchorText(html, "/professionals/add")).toContain("Mon profil");
        expect(getAnchorText(html, "/profile")).toBeNull();
    });

    test("keeps client profiles linked to the client profile page", async () => {
        const html = await ejs.renderFile(navigationTemplate, {
            session: {
                userId: 7,
                userRole: "client",
                professionalId: null,
            },
            unreadCount: 0,
        });

        expect(getAnchorText(html, "/profile")).toContain("Mon profil");
        expect(getAnchorText(html, "/professionals/add")).toBeNull();
    });

    test("removes discovery links from the professional navigation", async () => {
        const html = await renderNavigation(0);

        expect(getAnchorText(html, "/search?lat=6.3703&lng=2.3912")).toBeNull();
        expect(getAnchorText(html, "/professionals")).toBeNull();
    });

    test("keeps discovery links in the client navigation", async () => {
        const html = await ejs.renderFile(navigationTemplate, {
            session: {
                userId: 7,
                userRole: "client",
                professionalId: null,
            },
            unreadCount: 0,
        });

        expect(getAnchorText(html, "/search?lat=6.3703&lng=2.3912")).toContain("Rechercher");
        expect(getAnchorText(html, "/professionals")).toContain("Professionnels");
    });
});
