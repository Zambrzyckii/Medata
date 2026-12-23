# Shared packages

Two pieces of code are shared, the shared library of the screens and the chassis of the C# services. Each is built once, published to GitHub Packages as a versioned package and installed by its version. This sheet shows the way from a change in the source to a running image, and where the tokens are. That the chassis travels the same way is a proposal.

## Diagram

How the two shared packages travel, in three frames. In the repository, web/shared and the chassis project hold their versions, and a tag starts a release. On GitHub, a publish workflow in GitHub Actions builds and tests the package, checks the tag against the source and publishes with the token of its run to GitHub Packages, npm for the shared package and NuGet for the chassis. In a build, an app or a C# service names the version it uses and installs it with a read token. The image holds the built app only and no token, and the cluster that runs it never asks GitHub Packages.

Frames: The repository, GitHub, A build, and what leaves it.

| Box | Title | Lines |
| --- | --- | --- |
| a1 | web/shared | the shared library of the screens / one Angular workspace / its package.json holds the version / Angular is its peer |
| a0 | A tag starts a release | shared-v1.4.1 or chassis-v2.0.0 / it names the package / and repeats the version of the source / pushed by you |
| a2 | The chassis project | outbox, inbox, tokens and telemetry / one C# project / its project file holds the version |
| b1 | Publish workflow | GitHub Actions, one per package / runs when its tag arrives / builds and tests the package / stops if tag and source differ / stops if the version exists / publishes once |
| t1 | Token of the run | GitHub gives it to one run / may write this repo's packages / gone when the run ends |
| b2 | GitHub Packages, npm | holds the shared package / every version stays / a read needs a token |
| b4 | One owner for both | the GitHub account of the repo / its name is the npm scope / and part of the NuGet feed |
| b3 | GitHub Packages, NuGet | holds the chassis / every version stays / a read needs a token |
| c1 | web/{app} | package.json names the version / .npmrc maps the scope to GitHub / npm installs with the read token |
| t2 | Read token | a personal token, classic kind / may read packages, nothing else / in the shell and as a build secret |
| c2 | A C# service | its project file names the version / nuget.config names the feed / restore uses the read token |
| c3 | The image | holds the built app only / no token in any layer / no .npmrc and no nuget.config |
| c4 | The cluster | runs the image / never asks GitHub Packages |

| From | To | Kind |
| --- | --- | --- |
| a1 web/shared | b1 Publish workflow | files and secrets |
| a2 The chassis project | b1 Publish workflow | files and secrets |
| t1 Token of the run | b1 Publish workflow | files and secrets |
| b1 Publish workflow | b2 GitHub Packages, npm | REST or WebSocket |
| b1 Publish workflow | b3 GitHub Packages, NuGet | REST or WebSocket |
| c1 web/{app} | b2 GitHub Packages, npm | REST or WebSocket |
| c2 A C# service | b3 GitHub Packages, NuGet | REST or WebSocket |
| t2 Read token | c1 web/{app} | files and secrets |
| t2 Read token | c2 A C# service | files and secrets |
| c1 web/{app} | c3 The image | files and secrets |
| c2 A C# service | c3 The image | files and secrets |
| c3 The image | c4 The cluster | files and secrets |

Legend: lilac bar, a token and who may hold it. Each dashed frame is a place. A dashed line carries files, a tag, a token or an image. A solid line is a call to GitHub.

#### Must do

- Give every app the same look, errors, push client and sign-in, and every C# service the same chassis, without copying files.
- Let an app or a service stay on an older version until its team moves.
- Make a version repeatable. The same version always holds the same code.
- Publish without a person holding a token that may write.
- Keep every token out of git, out of images and out of bundles.

#### Must hold

- A published version never changes. A fix gets a new version.
- Versions follow semantic versioning. A change that an app must follow raises the first number.
- The token that installs may only read packages. The token that publishes belongs to one run of the workflow and ends with it.
- A version is published within 5 minutes of its tag.
- Nothing new is built without the internet and without GitHub. What runs keeps running.
- The running cluster never asks GitHub Packages.
- Only npm packages of our scope come from GitHub Packages. Every other npm package still comes from the public registry.
- A package holds only what at least two apps or two services use.
- An install stops when Angular in the app is not the major version the shared package names.

### The two packages

| Package | Source | Kind | Name | Installed by |
| --- | --- | --- | --- | --- |
| shared library of the screens | web/shared | npm | shared, under the scope of the GitHub account that owns the repository | the five Angular apps |
| chassis | the chassis project | NuGet | the name of the project | every C# service, through the service template |

### Tokens

> GitHub Packages asks for a token on every install, also for a public package.

| Token | Held by | May | Lives in | Never in |
| --- | --- | --- | --- | --- |
| token of the run | one run of the publish workflow. GitHub creates it | write the packages of this repository | the run | anything that outlives the run |
| read token | you, and every image build | read packages, nothing else | an environment variable of the shell, and a build secret | git, an image layer, a bundle or a ConfigMap |

### A fix in the shared package, step by step

- 1. A fix lands in web/shared, and its version goes from 1.4.0 to 1.4.1 in the same commit.
- 2. You push the tag shared-v1.4.1.
- 3. The publish workflow of the shared package starts. It builds and tests the package.
- 4. It stops if the tag and the version in the source differ, or if 1.4.1 is published already.
- 5. It publishes 1.4.1 with the token of the run.
- 6. The catalog app raises the version in its package.json and installs. The other four apps stay on 1.4.0.
- 7. The image build of the catalog installs with the read token as a build secret, builds the bundle and copies only the bundle into the image.
- 8. The new image reaches the cluster. No pod ever saw a token.

### Where the settings live

> The token itself is in none of these files.

| File | Holds |
| --- | --- |
| web/shared/package.json | the name with the scope, the version, Angular as a peer and GitHub Packages as the place to publish to |
| web/{app}/.npmrc | one line that maps the scope to GitHub Packages, and one that reads the token from the environment |
| web/{app}/package.json | the version of the shared package this app uses |
| web/{app}/Dockerfile | the install step, which gets the token as a build secret |
| the project file of the chassis | the name and the version of the chassis |
| nuget.config of the repository | the NuGet feed of GitHub Packages, next to the public one |
| the workflow files | one publish workflow per package, started by its tag |

### When something fails

| What | Effect |
| --- | --- |
| GitHub is down, or the laptop is offline | no install and no publish. Running pods do not notice |
| The read token has expired | every install is refused. A new token is made by hand |
| A broken version was published | it stays. The fix is the next version, and an app that took the broken one moves on |
| Angular in an app is a major version ahead of the shared package | the install stops on the peer dependency, until the shared package follows |
| The tag and the source disagree | the workflow stops before it publishes |
| Two apps use different versions | allowed. Each bundle carries the version its app installed |
| A token lands in a commit | it is revoked at once, and a new one is made. Deleting the commit is not enough |

### Not in this design yet

| Topic | State |
| --- | --- |
| Images | Where images are kept is still the Local cluster card. GitHub has a container registry as well |
| The rest of CI | This page names CI for images and for event schemas, and draws it nowhere |
| Public or private | Whether the repository and its packages are public is your call. A public package is free and still needs a token to install |
| Renewing the read token | A personal token can expire. Nothing reminds you |
| Which feed a NuGet package may come from | nuget.config names two feeds. Tying the chassis to the GitHub feed alone is not designed |
| Working offline | Nothing keeps copies beyond what npm and NuGet cache by themselves |

### Hard spots

#### GitHub Packages holds the packages

_Your call_

The shared package of the screens is published to GitHub Packages and installed from there.

> Instead of a registry of our own beside the cluster, which works offline and needs no token to read.

#### A workflow publishes, not a person

_Your call_

A tag starts a GitHub Actions workflow, and the workflow publishes with the token of its run.

> Instead of publishing from your machine, which needs a personal token that may write. It is the first workflow of this project, so it brings GitHub Actions in.

#### The chassis travels the same way

_My proposal_

The chassis goes to the NuGet feed of GitHub Packages, so both packages have one home and one kind of token.

> Instead of a second place for NuGet packages. You decided for the package of the screens, and this card extends it.

#### A tag per package

_My proposal_

The tag names the package and the version, for example shared-v1.4.1.

> Instead of one version for the whole repository, which would publish the chassis again for a change in a stylesheet.

#### The version lives in the source

_My proposal_

The package file holds the version, and the workflow refuses a tag that says something else.

> Instead of a version that exists only in a tag, which the source cannot show.

#### Only a read token leaves GitHub

_My proposal_

The laptop and the image builds hold a token that may read packages and nothing else.

> Instead of one token for everything.

#### The token is a build secret

_My proposal_

An image build hands the token to the one step that installs. No layer keeps it.

> Instead of a build argument or a copied .npmrc. Both stay readable in the image and its history.

#### The scope maps to the registry

_My proposal_

Only npm packages of our scope come from GitHub Packages. Everything else comes from the public registry.

> Instead of sending every install through GitHub.

#### Apps move at their own pace

_My proposal_

A new version changes no app until that app raises the number in its package.json.

> Instead of every app following the newest state, which one workspace would have given.

#### Semantic versions

_My proposal_

The first number rises when an app must change to follow.

> Instead of dates or build numbers, which say nothing about what breaks.
