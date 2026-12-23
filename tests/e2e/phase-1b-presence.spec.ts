import {expect,test} from "@playwright/test";
test("anonymous heartbeat is a safe no-op and visibility API requires authentication",async({request})=>{
 const heartbeat=await request.post("/api/presence/heartbeat");expect(heartbeat.status()).toBe(204);
 expect((await request.get("/api/presence/visibility")).status()).toBe(401);
 expect((await request.patch("/api/presence/visibility",{data:{hidePresence:true}})).status()).toBe(401);
});