/** AAA VFX lab entry: ?variant=rain opens the Frost Rain lab (src/lab/frost-rain), every other variant the r9 lab. */
if (new URLSearchParams(location.search).get("variant") === "rain") void import("./frost-rain/main");
else void import("./aaa-vfx-test");
export {};
