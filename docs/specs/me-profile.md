# Me profile — functional specification (partial)

**Status:** partial. This covers only the groups section on `/me`. The rest of the Me profile
(personal information, emergency contacts, connected services) was built before specs and is not
described here.

**Issue:** pending. The Feature and Task are not filed yet.

## Groups

A section titled **Your groups**, above "More about you". It lists the groups the signed-in person
belongs to. It grants nothing: the names are display only, and every backend re-checks the caller.

- **Where the names come from.** The `groups` claim of the id_token, read through
  `useAsgardeoGroups`. No new request, scope, or configuration. A repeated name is shown once.
  Names are sorted alphabetically and rendered as text, never as markup.
- **Caption.** "These come from your WSO2 sign-in." It shows when the section is open.
- **Starts closed.** Open state lasts for the life of the tab, the same as the other sections on
  this page. Once open, the list scrolls past 320px.
- **Resolving.** A spinner named "Loading your groups". This is not an empty list.
- **Failed.** The token could not be read. An error with Retry. This is not "You're not in any groups."
- **Empty.** "You're not in any groups."
- **Populated.** One chip per distinct group name.
