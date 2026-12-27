# Example: tests for Firestore rules

File `firestore.rules.test.js` with the Firebase rules unit testing SDK (pin the version):

```javascript
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const fs = require("fs");

let testEnv;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-firestore-rules",
    firestore: {
      rules: fs.readFileSync("firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

test("unauthenticated user cannot read notes", async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  await assertFails(db.doc("notes/n1").get());
});

test("owner can read their own note", async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc("notes/n1").set({ ownerId: "alice", title: "t", body: "b", createdAt: new Date() });
  });
  const db = testEnv.authenticatedContext("alice").firestore();
  await assertSucceeds(db.doc("notes/n1").get());
});

test("other user cannot read a note they do not own", async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc("notes/n1").set({ ownerId: "alice", title: "t", body: "b", createdAt: new Date() });
  });
  const db = testEnv.authenticatedContext("bob").firestore();
  await assertFails(db.doc("notes/n1").get());
});
```

Install the test SDK, pinning versions. `@firebase/rules-unit-testing` 6 needs Node.js 24.12 or later and the `firebase` package. The emulator comes with the Firebase CLI.

```bash
npm install --save-dev @firebase/rules-unit-testing@6.0.0 firebase@13.5.1 jest@30.5.2
```

Run the emulator in one shell:

```bash
firebase emulators:start --only firestore
```

Run tests in another:

```bash
npx jest firestore.rules.test.js
```
