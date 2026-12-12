"""Exercise the user map, including live updates, without changing real project files."""

import argparse
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills" / "work-relay"


def run(browser, tmp, shots):
    example = SKILL / "examples" / "project"
    catalog = tmp / "project.json"
    board = tmp / "work-relay.json"
    shutil.copy(example / "project.json", catalog)
    shutil.copy(example / "work-relay.json", board)
    args = ["node", str(SKILL / "scripts/project.cjs"), str(catalog), str(board)]
    static = tmp / "project.html"
    subprocess.run([*args, str(static)], check=True)
    errors = []

    def open_map(url, offline):
        page = browser.new_page(
            offline=offline, viewport={"width": 1440, "height": 950}
        )
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(6000)
        page.goto(url)
        expect(page.locator(".module")).to_have_count(6)
        return page

    def capture(name):
        if shots:
            page.screenshot(path=ROOT / "docs" / (name + ".png"), full_page=True)

    page = open_map(static.as_uri(), True)
    expect(page.locator("#metrics")).to_contain_text("18 项功能")
    capture("project-map")
    expect(page.locator("#content")).to_be_hidden()
    page.click(".projectOpen")
    expect(page.locator("#content .moduleTree button")).to_have_count(6)
    page.click("#closeSide")
    expect(page.locator("#content")).to_be_hidden()
    original = page.inner_text("#scale")
    page.click("[data-zoom=in]")
    assert page.inner_text("#scale") != original
    bounds = page.locator("#map").bounding_box()
    before = page.locator(".network").get_attribute("style")
    page.mouse.move(bounds["x"] + bounds["width"] / 2, bounds["y"] + 80)
    page.mouse.down()
    page.mouse.move(bounds["x"] + bounds["width"] / 2 + 40, bounds["y"] + 100, steps=4)
    page.mouse.up()
    after = page.locator(".network").get_attribute("style")
    assert before != after
    page.click(".moduleOpen[data-module=plan]")
    expect(page.locator(".focused")).to_be_visible()
    page.click("#closeSide")
    expect(page.locator(".network")).to_have_attribute("style", after)
    page.click("#scale")
    assert page.inner_text("#scale") == original
    expect(page.locator(".functionRow")).to_have_count(18)
    expect(page.locator(".functionRow .state.done")).to_have_count(17)
    expect(page.locator('.functionRow[data-feature="exports"]')).to_contain_text(
        "部分通过"
    )
    page.click("#tools [data-status=review]")
    expect(page.locator(".functionRow")).to_have_count(1)
    page.click("#tools [data-status=done]")
    expect(page.locator(".functionRow")).to_have_count(17)
    page.click("#tools [data-status=all]")
    page.click('.functionRow[data-feature="history"]')
    expect(page.locator("#content .featureButton[aria-expanded=true]")).to_contain_text(
        "历史快照"
    )
    page.click("#tabs [data-mode=map]")
    for width in (375, 768, 1024, 1440):
        page.set_viewport_size({"width": width, "height": 960})
        for tab in ("split", "read", "map"):
            page.click("#tabs [data-mode=" + tab + "]")
            expect(page.locator("#work")).to_have_class(tab)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
                width,
                tab,
            )
    page.click('button.moduleOpen[data-module="dev"]')
    expect(page.locator("#content")).to_contain_text("部分通过")
    expect(page.locator(".focused .leaf")).to_have_count(3)
    page.click('#content .moduleTree [data-feature="exports"]')
    expect(page.locator("#content")).to_contain_text("不同客户端的实际接续")
    page.click("#content [data-panel=updates]")
    expect(page.locator("#content .updates")).to_contain_text("不同客户端的实际接续")
    expect(page.locator("#content .decision")).to_contain_text("跨客户端接续单独复验")
    page.click("#content .sideBack")
    expect(page.locator("#content .moduleTree")).to_be_visible()
    page.click('[data-toggle="local"]')
    expect(page.locator(".module")).to_have_count(6)
    page.click('[data-toggle="local"]')
    expect(page.locator(".focused .leaf")).to_have_count(3)
    divider = page.locator("#divider")
    divider.focus()
    page.keyboard.press("ArrowRight")
    expect(divider).to_have_attribute("aria-valuenow", "60")
    r = divider.bounding_box()
    page.mouse.move(r["x"] + 4, r["y"] + 60)
    page.mouse.down()
    page.mouse.move(r["x"] - 30, r["y"] + 60, steps=5)
    page.mouse.up()
    assert int(divider.get_attribute("aria-valuenow")) < 60
    page.click("#tabs [data-mode=read]")
    expect(page.locator("#evidence")).to_contain_text("文件导出与回读")
    page.click('#tree [data-feature="history"]')
    expect(page.locator("#evidence h3")).to_have_text("历史快照")
    page.go_back()
    expect(page.locator("#evidence h3")).to_have_text("跨工具接续")
    page.fill("#search", "文件归属")
    page.press("#search", "Enter")
    expect(page.locator("#content h2")).to_have_text("代码协同")
    expect(page.locator("#evidence")).to_contain_text("C1")
    page.click("[data-toggle=left]")
    expect(page.locator("#tree")).to_have_class("only")
    page.click('#evidence [data-module="dispatch"]')
    expect(page.locator("#content h2")).to_have_text("任务派发")
    expect(page.locator("#tree")).to_have_class("only")
    page.click("[data-toggle=left]")
    page.fill("#search", "跨工具接续")
    page.press("#search", "Enter")
    expect(page.locator("#evidence h3")).to_have_text("跨工具接续")
    capture("project-reader")
    page.click("#tabs [data-mode=map]")
    page.click(".hub [data-toggle=pending]")
    assert 0 < page.locator(".module").count() < 6
    page.close()

    data = json.loads(board.read_text())
    modules = json.loads(catalog.read_text())
    modules["modules"][0]["features"] += [
        {
            "id": "future",
            "name": "计划功能",
            "planned": True,
            "description": "尚未开始",
        },
        {"id": "unknown", "name": "历史模块入口", "description": "旧工作尚未关联"},
    ]
    catalog.write_text(json.dumps(modules))
    with subprocess.Popen(
        [*args, "--live"], text=True, stdout=subprocess.PIPE
    ) as server:
        try:
            url = server.stdout.readline().strip().split()[-1]
            page = open_map(url, False)
            assert page.request.post(url + "progress.json").status == 405
            assert page.request.get(url + "work-relay.json").status == 404
            expect(page.locator(".functionRow")).to_have_count(20)
            expect(page.locator(".functionRow[data-feature=future]")).to_contain_text(
                "规划中"
            )
            expect(page.locator(".functionRow[data-feature=unknown]")).to_contain_text(
                "未关联"
            )
            page.click(".moduleOpen[data-module=plan]")
            expect(page.locator("#content")).to_contain_text("规划中")
            expect(page.locator("#content")).to_contain_text("未关联")
            page.fill("#search", "跨工具接续")
            page.press("#search", "Enter")
            page.click("#tabs [data-mode=read]")
            expect(page.locator("#evidence")).to_contain_text("部分通过")
            page.click("[data-toggle=left]")
            start = page.url
            node = next(n for n in data["items"] if n["id"] == "V3")
            node["verified"].append("不同客户端的实际接续")
            node["publicEvidence"] = "合成验收回执已更新"
            node["proof"] = "PRIVATE_DEV_LOG"
            data["revision"] += 1
            board.write_text(json.dumps(data))
            expect(page.locator("#evidence")).to_contain_text(
                "合成验收回执已更新", timeout=8000
            )
            expect(page.locator("#evidence .state")).to_have_text("已完成")
            assert (
                page.url == start
                and page.locator("#tree").get_attribute("class") == "only"
            )
            assert (
                "PRIVATE_DEV_LOG" not in page.request.get(url + "progress.json").text()
            )
            expect(page.locator("#metrics")).to_contain_text("18 项已完成")
            node["version"] = "v0.2"
            data["revision"] += 1
            board.write_text(json.dumps(data))
            expect(page.locator("#evidence")).to_contain_text(
                "版本待更新", timeout=8000
            )
            expect(page.locator("#metrics")).to_contain_text("17 项已完成")
            board.write_text("{")
            expect(page.locator("#notice")).to_be_visible(timeout=8000)
            expect(page.locator("#evidence h3")).to_have_text("跨工具接续")
            node["state"] = "doing"
            node["version"] = "v0.3"
            node["verified"] = []
            node["publicEvidence"] = "更新后继续联验"
            board.write_text(json.dumps(data))
            expect(page.locator("#evidence")).to_contain_text(
                "更新后继续联验", timeout=8000
            )
            expect(page.locator("#notice")).to_be_hidden()
            assert page.url == start
            with page.expect_download() as dl:
                page.click("#export")
            copy = tmp / "snapshot.html"
            dl.value.save_as(copy)
            assert "PRIVATE_DEV_LOG" not in copy.read_text()
            page.close()
        finally:
            server.terminate()
            server.wait(timeout=5)
    page = open_map(copy.as_uri(), True)
    expect(page.locator("#sync")).to_contain_text("离线快照")
    expect(page.locator(".functionRow[data-feature=exports]")).to_contain_text("开发中")
    page.click("#tools [data-status=doing]")
    expect(page.locator(".functionRow")).to_have_count(1)
    page.click(".functionRow[data-feature=exports]")
    expect(page.locator("#content")).to_contain_text("更新后继续联验")
    assert not errors, errors
    print(
        "PASS: project map, 4 widths, split resize, reader, evidence, search, back, scope, live refresh, invalid input retry, offline snapshot"
    )


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--channel", default=None)
    ap.add_argument("--screenshots", action="store_true")
    config = ap.parse_args()
    with (
        TemporaryDirectory(prefix="pytest_relay_project_") as temp,
        sync_playwright() as pw,
    ):
        browser = pw.chromium.launch(
            channel=config.channel,
            headless=True,
            args=[
                "--use-mock-keychain",
                "--password-store=basic",
                "--no-default-browser-check",
                "--no-first-run",
            ],
        )
        try:
            run(browser, Path(temp), config.screenshots)
        finally:
            browser.close()
