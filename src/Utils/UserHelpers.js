const { User } = require("../Models/users.model")

const addFollowState = async (users, viewerId) => {
  const viewer = await User.findById(viewerId).select("following").lean()
  const followingSet = new Set((viewer?.following ?? []).map(String))
  
  return users.map(u => ({ ...u, isFollowedByMe: followingSet.has(String(u._id)) }))
}

module.exports = {
  addFollowState
}