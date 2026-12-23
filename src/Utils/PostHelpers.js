const { User } = require("../Models/users.model")

const withStats = (post, viewerId, savedSet) => {
  const { likes = [], ...rest } = post
  return {
    ...rest, 
    likesCount: likes.length,
    isLikedBySelf: likes.some(id => id.equals(viewerId)),
    isSavedBySelf: savedSet.has(post._id.toString()),
    isOwnPost: post.authorId?._id?.equals(viewerId) ?? false
  }
}

const getSavedSet = async (viewerId) => {
  const viewer = await User.findById(viewerId).select("savedPosts").lean()
  return new Set((viewer?.savedPosts ?? []).map(String))
}

const MENTION_POPULATE = { path: "mentions", select: "username" }

module.exports = {
  withStats,
  getSavedSet,
  MENTION_POPULATE
}