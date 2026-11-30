const { Posts } = require("../Models/posts.model")
const { User } = require("../Models/users.model")
const AppError = require("./AppError")

const canViewUser = async (viewerId, targetUser) => {
  return targetUser.isProfilePublic 
    || targetUser._id.equals(viewerId)
    || Boolean(await User.exists({ _id: viewerId, following: targetUser._id }))
}

const loadViewablePost = async (postId, viewerId, select = "") => {
  const post = await Posts.findById(postId).select(`authorId ${select}`).lean()
  if(!post){
    throw new AppError("Post not found.", 404)
  }
  const author = await User.findById(post.authorId).select("isProfilePublic").lean()
  if(!author || !(await canViewUser(viewerId, author))){
    throw new AppError("This account is private.", 403)
  }
  return post
}

module.exports = {
  canViewUser,
  loadViewablePost
}