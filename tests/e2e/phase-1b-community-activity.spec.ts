import {expect,test} from "@playwright/test";
test("community page renders its own aggregate activity panel",async({page})=>{
 await page.goto("/communities/pubg-mobile");
 await expect(page.getByRole("region",{name:"Community activity"})).toBeVisible();
 await expect(page.getByText("COMMUNITY MEMBERS")).toBeVisible();
 await expect(page.getByText("ACTIVE TODAY")).toBeVisible();
 await expect(page.getByText("ACTIVE 7 DAYS")).toBeVisible();
});