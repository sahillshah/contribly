const mongoose = require("mongoose");
const { githubApi } = require("../services/githubClient");
const { rateLimit } = require("express-rate-limit");
const writeLimit = rateLimit({
  windowMs: 60000,
  limit: 30,
  keyGenerator: req => req.account,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many board changes. Try again in a minute." },
});
const Team = mongoose.model(
  "Team",
  new mongoose.Schema({
    name: String,
    owner: { type: String, index: true },
    members: [{ _id: false, id: { type: String, index: true }, login: String }],
    cards: [{ url: String, by: String, stage: String }],
  }),
);
async function list(req, res) {
  const rows = await Team.find({ "members.id": req.account }).limit(50).lean();
  res.json({ success: true, data: rows });
}
function install(router, auth) {
  router.get("/team", auth, list);
  router.post("/team", auth, writeLimit, async (req, res) => {
    const { action, id, login, url, name, card, stage, memberId } = req.body || {};
    const user = req.account;
    const fail = () =>
      res
        .status(400)
        .json({
          message:
            "Check permissions, public GitHub name, issue link or board limits.",
        });
    const member = { _id: id, "members.id": user };
    if (
      action === "create" &&
      typeof name === "string" &&
      name.trim() &&
      name.length <= 50 && !/[\x00-\x1f\x7f]/.test(name) &&
      (await Team.countDocuments({ owner: user })) < 10
    ) {
      await Team.create({
        owner: user,
        name: name.trim(),
        members: [{ id: user, login: req.login }],
      });
    } else {
      if (!mongoose.isObjectIdOrHexString(id)) return fail();
      let result;
      if (
        action === "invite" &&
        typeof login === "string" &&
        /^[\w-]{1,39}$/.test(login) &&
        (await Team.exists({ _id: id, owner: user }))
      ) {
        const { data } = await githubApi.get("/users/" + login);
        if (!Number.isSafeInteger(data?.id) || data.id <= 0 ||
            typeof data.login !== "string" || data.login.toLowerCase() !== login.toLowerCase())
          return fail();
        result = await Team.updateOne(
          {
            _id: id,
            owner: user,
            "members.19": { $exists: false },
            "members.id": { $ne: String(data.id) },
          },
          { $push: { members: { id: String(data.id), login: data.login } } },
        );
      } else if (
        action === "add" &&
        typeof url === "string" && url.length <= 256 &&
        !url.includes("/../") && !url.includes("/./") &&
        /^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/issues\/\d+$/.test(url)
      ) {
        result = await Team.updateOne(
          {
            ...member,
            "cards.99": { $exists: false },
            "cards.url": { $ne: url },
          },
          { $push: { cards: { url, stage: "Open", by: req.login } } },
        );
      } else if (
        action === "stage" &&
        mongoose.isObjectIdOrHexString(card) &&
        ["Open", "Working", "In review", "Done"].includes(stage)
      ) {
        result = await Team.updateOne(
          { ...member, "cards._id": card },
          { $set: { "cards.$.stage": stage, "cards.$.by": req.login } },
        );
      } else if (action === "remove" && mongoose.isObjectIdOrHexString(card))
        result = await Team.updateOne(member, {
          $pull: { cards: { _id: card } },
        });
      else if (action === "revoke" && typeof memberId === "string" &&
               /^[1-9][0-9]{0,15}$/.test(memberId) && memberId !== user)
        result = await Team.updateOne(
          { _id: id, owner: user, "members.id": memberId },
          { $pull: { members: { id: memberId } } },
        );
      else if (action === "leave")
        result = await Team.updateOne(
          { ...member, owner: { $ne: user } },
          { $pull: { members: { id: user } } },
        );
      else if (action === "delete")
        result = await Team.deleteOne({ _id: id, owner: user });
      if (!result?.modifiedCount && !result?.deletedCount) return fail();
    }
    return list(req, res);
  });
}
async function clear(account) {
  await Team.deleteMany({ owner: account });
  await Team.updateMany(
    { "members.id": account },
    { $pull: { members: { id: account } } },
  );
}
module.exports = { install, clear };
