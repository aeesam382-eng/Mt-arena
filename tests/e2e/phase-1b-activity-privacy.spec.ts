import {expect,test} from "@playwright/test";
test("dashboard redirects guests and presence preference endpoint does not expose identity",async({page,request})=>{
 await page.goto("/dashboard");await expect(page).toHaveURL(/\/login/);
 const response=await request.get("/api/presence/visibility");expect(response.status()).toBe(401);
 const body=await response.json();expect(body).not.toHaveProperty("email");expect(body).not.toHaveProperty("sessionId");expect(body).not.toHaveProperty("token");
});