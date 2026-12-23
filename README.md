# Tint

**Split a cost without naming a sum.** For a trip, a gift or the rent, when an equal share is too much for someone. Everyone seals the most they can give, and a contract works out fair shares without opening a single envelope.

[Open Tint](https://noutbook2000.github.io/tint/) · BNB testnet · built with the Zama Protocol

![Six envelopes with faces. Everybody looks at your number and nobody can read it.](docs/home.jpg)

## Why

Six friends plan a trip that costs 1,200. Split evenly, that is 200 each. Taras cannot afford 200, but saying so in the group chat is awkward, so he writes "Sure, I'm in".

With Tint nobody has to say it. Everyone writes down their limit, the numbers are encrypted in the browser, and the contract counts on encrypted numbers. It announces one thing only: enough, or not enough.

- **Enough:** the total goes where it should, and everybody gets the rest of their money back.
- **Not enough:** everybody gets everything back, and nobody learns whose sum fell short.

## Where it helps

Any cost that 3 to 10 people share but cannot split equally.

| | What people keep to themselves | What Tint changes |
|---|---|---|
| A trip with friends | "I can't afford 200 this month." | Taras seals 80, the others cover the rest, and nobody learns that he paid less. |
| A gift from the team | "Everyone will see that I gave the least." | There is no list to look at. The team sees only that there is enough. |
| Rent in a shared flat | "I earn half of what you two earn." | Each person seals what they can pay this month and tells nobody their salary. |
| Help for a friend | "I can give only 20. That looks bad." | The whole sum arrives at once. Nobody can tell the small gifts from the big ones. |
| Repairs in the building | "If I can't pay, all the neighbours will know." | The neighbours learn one thing: enough or not enough. |
| An audit for several teams | "If we show our budget, they will ask us for more." | Crypto projects share the price of a security check and keep their budgets to themselves. |

![Six envelopes with the names of shared costs. The open letter is about rent.](docs/uses.jpg)

## Try it

**Without a wallet.** Press *Practice* on the site. It plays the other five friends for you, right in the page.

**For real, alone.** You need a browser wallet and about 0.001 test BNB. The site shows where to get it free and hands out the test dollars itself.

1. *Start a round*: say how much you need, what for and how many of you there are. Three is enough.
2. *Seal my envelope*: write your maximum.
3. *Trying it alone? Add a test friend*, twice. Each friend is a throwaway wallet that really joins with its own encrypted envelope. You will not see its number either.
4. *Count without opening*, then *Show what I pay* and *Send the money*.

**With friends.** Send them the link from step 1. It is the whole invitation.

## How the shares are worked out

The share grows equally for everyone. Whoever reaches their limit stops there, and the rest cover the difference equally.

| 1,200 for the trip | Taras | Ira | Den | Olya | You | Mark |
|---|---|---|---|---|---|---|
| Sealed maximum | 80 | 150 | 250 | 270 | 300 | 330 |
| Pays | 80 | 150 | 242.50 | 242.50 | 242.50 | 242.50 |

So we need the lowest level `L` at which `sum(min(max_i, L))` reaches the target. For limits sorted in ascending order, with `P_k` the sum of the first `k`:

```
L = max over k = 0..n-1 of ceil((target - P_k) / (n - k))
```

[`FairLevel.sol`](contracts/FairLevel.sol) does this on encrypted numbers. A fixed sorting network puts them in order, and every step runs for every person whatever the numbers are. Neither the path nor the gas says anything about who gave less.

![Not enough. Everybody whistles: it was not me.](docs/not-enough.jpg)

## Who sees what

| | Only you | Whoever has the link | Everyone |
|---|---|---|---|
| Your maximum | yes | | |
| What you pay in the end | yes | | |
| Names and what the money is for | | yes | |
| Wallet addresses, the target, who receives it | | | yes |
| Whether it was enough | | | yes |

On the site your own envelope is printed in red and you hold a red film. Red film swallows red ink, so it opens your number and no other.

### What Tint cannot hide

- **All the others together can work out your share.** If everyone else compares what they paid, the difference is yours. That is why a round starts at three people.
- **Your own share tells you a little.** You know what the others paid together. If you got money back, you know that nobody paid more than you.
- **The link is a key.** Anyone who has it can read the names and take a free seat. Only the host can start the count, after checking that everyone at the table is a friend.
- **It is a testnet project.** The contracts have not been audited, and the secrecy of the numbers rests on the Zama Protocol.

Shares are rounded up to 0.0001 of a dollar, so the recipient may get up to 0.0009 more than the target.

## How it is built

- **Joining is one transaction.** `confidentialTransferAndCall` of the ERC-7984 token moves the encrypted maximum and hands [`Pot.sol`](contracts/Pot.sol) the invitation. The amount is never in the clear, not even for the contract.
- **The link is made for one round.** Its secret part stays after the `#`, so it is never sent to a server. It holds a private key: the key's address names the round, and the key signs the address of each person who joins, so a signature copied from the network is useless to anybody else. The title and the names are encrypted with a key derived from the same secret.
- **Rights to decrypt are narrow.** You may decrypt your own maximum and your own share. The one value opened for everyone is `enough`.
- **No server.** The site is static files. It talks to BNB testnet, to the Zama relayer and to your wallet.
- **Nobody is stuck.** Until the count you can take your envelope back. The host can count without a friend who never came, if at least three are in. After the count anyone can send the money.

| Gas on BNB testnet | 3 people | 10 people |
|---|---|---|
| Join, each | 1.2 million | 1.2 million |
| Count | 0.9 million | 4.2 million |
| Send the money | 1.5 million | 4.0 million |

### Contracts on BNB testnet

| | |
|---|---|
| Pot | [`0x5E793Dc040D832577C6Fdd8Af2F022D255d1cd50`](https://testnet.bscscan.com/address/0x5E793Dc040D832577C6Fdd8Af2F022D255d1cd50) |
| Test dollars, 1,000 for everyone | [`0x712E226eefe0E79Eaa788d40bfb7cD9DEb53315a`](https://testnet.bscscan.com/address/0x712E226eefe0E79Eaa788d40bfb7cD9DEb53315a) |
| cUSDCMock, the confidential token by Zama | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |

The source of the first two is verified on Sourcify and matches the deployed code exactly: [Pot](https://repo.sourcify.dev/97/0x5E793Dc040D832577C6Fdd8Af2F022D255d1cd50), [Test dollars](https://repo.sourcify.dev/97/0x712E226eefe0E79Eaa788d40bfb7cD9DEb53315a).

## Run it

Node 22.23.4 or newer.

```bash
npm ci
npx hardhat test
```

The tests check the encrypted split against a plain reference on fixed cases and on 120 random groups, and walk a round through every stage, including the ones that must fail.

The site, connected to BNB testnet:

```bash
cd site
npm ci
npm run dev
```

The whole path on your own computer, without a wallet and without fees, takes three terminals:

```bash
npx hardhat node
npx hardhat run scripts/local.ts
cd site && npm run local
```

Then open `http://localhost:4175/round.html?as=1`. The number picks one of the test accounts, so `?as=2` with the same link is your friend.

With the site installed too, `npx hardhat run --network rehearsal scripts/rehearse.ts` plays a round with real encryption on a copy of BNB testnet, and `node site/scripts/check-deployment.js` compares the live contracts with this code.

## Neighbours

[FHESplit](https://github.com/Wagalidoom/ethrome) showed private expense splitting on encrypted numbers at ETHRome 2025. [QuietShare](https://github.com/Datwebguy/QuietShare) keeps a private group pot on Flare, [ShieldSplit](https://github.com/hongzhi-zhao/shield-split) splits bills with shielded payments, and [SubShare](https://github.com/kaspefarkesz/SubShare_Z) shares subscriptions. In the ones we read, the shares are set by people. Tint works them out from limits that nobody reveals.

## License

[MIT](LICENSE). The Hardhat setup comes from the FHEVM template by Zama and keeps [its own license](LICENSE-template), and so do the libraries.
