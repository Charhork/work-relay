"""End-to-end checks with an isolated browser. Optionally refresh README screenshots."""

import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills" / "work-relay"


def verify(page, folder, shots):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on(
        "request",
        lambda req: (
            errors.append(req.url) if req.url.startswith(("http:", "https:")) else None
        ),
    )
    page.set_default_timeout(4000)
    page.goto((folder / "work-relay.html").as_uri())
    page.wait_for_selector(".node")

    def capture(name):
        if shots:
            page.evaluate("document.fonts.ready")
            page.screenshot(
                path=ROOT / "docs" / (name + ".png"),
                full_page=True,
                animations="disabled",
            )

    def load(record):
        page.click("#files")
        page.set_input_files(
            "#import",
            {
                "name": "sample.json",
                "mimeType": "application/json",
                "buffer": json.dumps(record).encode(),
            },
        )

    def save(kind, name):
        page.click("#files")
        with page.expect_download() as dl:
            page.click(kind)
        path = folder / name
        dl.value.save_as(path)
        return path

    def check_nodes(count):
        page.wait_for_function(
            """n=>{
        const cards=Array.from(document.querySelectorAll('.node'),el=>el.getBoundingClientRect());
        return cards.length===n&&cards.every((a,i)=>a.width>0&&cards.every((b,j)=>
           i===j||a.left>=b.right||a.right<=b.left||a.top>=b.bottom||a.bottom<=b.top));
        }""",
            arg=count,
        )
        assert page.evaluate("document.body.scrollWidth<=window.innerWidth")
        assert not page.locator("#edges").locator('[d*="NaN"]').count()

    def dismiss():
        page.keyboard.press("Escape")

    for example in ("0", "1", "2"):
        page.select_option("#scenes", example)
        for width in (375, 768, 1024, 1150, 1440):
            page.set_viewport_size({"width": width, "height": 936})
            check_nodes(6)
            assert page.locator("#edges g").count() == 6
            page.click("#listBtn")
            assert page.locator(".listrow").count() == 6
            assert page.evaluate("document.body.scrollWidth<=window.innerWidth")
            page.click("#mapBtn")
    print("15 case/width combinations checked in graph and list views")
    page.select_option("#scenes", "0")
    page.evaluate("window.scrollTo(0,0)")
    assert page.inner_text("#count") == "2 / 6 项"
    assert "受阻" in page.inner_text('[data-node="T4"].node')
    assert "进行中" in page.inner_text('[data-node="T5"].node')
    capture("work-map")
    page.click("#filter")
    assert page.locator(".node.dim").count() == 3
    page.click("#filter")
    page.click("#history")
    assert "末页必须显式返回 null" in page.inner_text("#panelBody")
    with page.expect_download() as dl:
        page.click('[data-old="0"]')
    old = json.loads(dl.value.path().read_text())
    assert old["revision"] == 1 and "允许省略" in old["purpose"] and not old["history"]
    dismiss()
    page.select_option("#role", "do")
    page.select_option("#people", "前端 Agent")
    page.click("#listBtn")
    assert page.locator(".listrow").count() == 1 and "接入列表翻页" in page.inner_text(
        "#table"
    )
    page.select_option("#scenes", "1")
    page.select_option("#role", "plan")
    assert "复验正常重试" in page.inner_text("#table")
    page.select_option("#scenes", "2")
    page.click("#audit")
    assert "src/router.ts" in page.inner_text("#panelBody")
    page.click('[data-issue="T2"]')
    assert "迁移设置路由" in page.inner_text("#detail")
    page.click("#edit")
    assert "src/router.ts" in page.input_value("#writes")
    page.fill("#writes", "src/settings.ts")
    page.click("#editForm button[type=submit]")
    assert page.inner_text("#audit").endswith("0")
    page.select_option("#scenes", "0")
    page.click("#mapBtn")
    page.click("#edit")
    page.select_option("#state", "done")
    page.click("#editForm button[type=submit]")
    assert page.locator("#editDialog").is_visible()
    proof = "示例测试回执，空结果和末页都返回 nextCursor: null。"
    page.fill("#proof", proof)
    page.fill("#next", "")
    page.click("#editForm button[type=submit]")
    assert page.inner_text("#count") == "3 / 6 项"
    assert "待开始" in page.inner_text('[data-node="T4"].node')
    assert "受阻" in page.inner_text('[data-node="T6"].node')
    page.click("#handoff")
    memo = page.input_value("#memo")
    assert len(memo.splitlines()) == 4 and proof.rstrip("。") in memo
    dismiss()
    js = save("#json", "saved.json")
    assert json.loads(js.read_text())["revision"] == 3
    md = save("#md", "record.md")
    assert proof in md.read_text()
    assert (
        "pnpm test search-api" in md.read_text() and "api/search.ts" in md.read_text()
    )
    assert "api/search.ts" in memo and "feature/pagination" in memo
    html = save("#save", "saved.html")
    assert "客户端 · 取消重试" not in html.read_text()
    page.on("dialog", lambda d: d.accept())
    page.goto(html.as_uri())
    page.click('[data-node="T2"].node')
    assert page.inner_text("#count") == "3 / 6 项" and proof in page.inner_text(
        "#detail"
    )
    page.click("#goal")
    page.fill("#purposeInput", "增加服务端查询次数限制，响应契约不变。")
    page.fill("#why", "服务端新增查询次数限制。")
    for cb in page.locator("#affected input:not([value=T2])").all():
        cb.uncheck()
    page.click("#goalForm .primary")
    assert "待复查" in page.inner_text('[data-node="T2"].node')
    assert "受阻" in page.inner_text('[data-node="T4"].node')
    assert "进行中" in page.inner_text('[data-node="T5"].node')
    page.click("#history")
    assert "服务端新增查询次数限制" in page.inner_text("#panelBody")
    dismiss()
    page.click("#edit")
    page.fill("#proof", "服务端查询次数回归通过，末页仍显式返回 null。")
    page.fill("#review", "已复验查询次数和末页响应。")
    page.check("#ack")
    page.click("#editForm button[type=submit]")
    assert page.inner_text("#count") == "3 / 6 项"
    page.click("#files")
    page.click("#create")
    page.fill("#projectName", "新建项目")
    page.fill("#purposeInput", "增加 API 分页")
    page.click("#goalForm .primary")
    page.click("#first")
    page.fill("#taskName", "实现游标")
    page.fill("#criteria", "包含下一页游标")
    page.fill("#owner", "接口 Agent")
    page.click("#editForm button[type=submit]")
    check_nodes(1)
    load({"title": "不可导入", "items": [{"name": "环", "id": "a", "needs": ["a"]}]})
    expect(page.locator("#panelDialog .error")).to_contain_text("循环依赖")
    dismiss()
    assert page.inner_text("#title") == "新建项目"
    x = '</script><img src="x" onerror="window.broken=1">'
    items = [{"name": "结果", "id": "end", "needs": ["1", "2", "3", "4", "5"]}]
    for i in range(1, 6):
        items.append({"name": f"分组{i}", "id": str(i), "needs": ["start"]})
    items.append({"name": x, "id": "start"})
    load({"title": x, "items": items})
    check_nodes(7)
    page.set_viewport_size({"width": 375, "height": 800})
    check_nodes(7)
    assert page.locator("#scroller").evaluate("el=>el.scrollWidth>el.clientWidth")
    path = save("#save", "offline.html")
    another = page.context.new_page()
    another.on("pageerror", lambda e: errors.append(str(e)))
    another.goto(path.as_uri())
    assert another.inner_text("#title") == x and not another.locator("img").count()
    subprocess.run(
        [
            "node",
            str(SKILL / "scripts/render.cjs"),
            str(ROOT / "docs/release-check.json"),
            str(folder / "release"),
        ],
        check=True,
    )
    page.set_viewport_size({"width": 1440, "height": 936})
    page.goto((folder / "release/work-relay.html").as_uri())
    check_nodes(5)
    assert page.inner_text("#count") == "4 / 5 项"
    assert "待复核" in page.inner_text(".node.selected")
    assert "发布负责人" in (folder / "release/handoff.txt").read_text()
    capture("release-check")
    assert not errors, errors
    print(
        "Dependencies, role filters, audit, historical download, handoff, revision, offline export/reopen, add, invalid import and text escaping passed."
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--screenshots", action="store_true")
    ap.add_argument("--channel", default=None)
    args = ap.parse_args()
    with (
        TemporaryDirectory(prefix="pytest_work_relay_") as tmp,
        sync_playwright() as pw,
    ):
        folder = Path(tmp)
        subprocess.run(
            ["node", str(SKILL / "scripts/render.cjs"), "--examples", tmp], check=True
        )
        browser = pw.chromium.launch(
            channel=args.channel,
            headless=True,
            args=[
                "--use-mock-keychain",
                "--password-store=basic",
                "--no-default-browser-check",
                "--no-first-run",
            ],
        )
        try:
            context = browser.new_context(
                offline=True, viewport={"width": 1440, "height": 936}
            )
            verify(context.new_page(), folder, args.screenshots)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
