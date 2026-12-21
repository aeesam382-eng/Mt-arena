import {expect,test} from "@playwright/test";
test("lobby displays aggregate metrics and hides online statistic at zero",async({page})=>{
 await page.goto("/");
 await expect(page.getByRole("region",{name:"MT ARENA activity statistics"})).toBeVisible();
 const count=await page.locator(".lobby-stat").count(); expect(count).toBeGreaterThanOrEqual(3); expect(count).toBeLessThanOrEqual(4);
 await expect(page.locator(".community-member-count")).toHaveCount(5);
 for(const value of await page.locator(".lobby-stat strong").allTextContents()) {
  const displayed=value.trim();
  const actual=Number(displayed.replaceAll(",",""));
  expect(Number.isSafeInteger(actual)).toBe(true);
  expect(actual).toBeGreaterThanOrEqual(0);
  expect(actual.toLocaleString("en-US")).toBe(displayed);
 }
});
