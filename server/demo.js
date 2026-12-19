import { temporaryDatabase } from "../server/temporary.js";
import { serve } from "./start.js";
const mongo = await temporaryDatabase();
console.log("Temporary MongoDB. Demo edits disappear on exit.");
await serve(mongo.getUri("aftertrace"), true, () => mongo.stop());
