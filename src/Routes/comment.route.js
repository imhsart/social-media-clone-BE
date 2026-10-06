const express = require("express")
const router = express.Router()
const AppError = require("../Utils/AppError")
const isLoggedInUser = require("../Middlewares/auth.middleware")
const { Comments } = require("../Models/comments.model")
const { Posts } = require("../Models/posts.model")
const { getPagination, buildPage } = require("../Utils/Pagination")
const mongoose = require("mongoose")


router.param("postId", (req, res, next, id) => {
  if(!mongoose.isValidObjectId(id)){
    return next(new AppError("Invalid post ID.", 400))
  }
  next()
})

router.param("userId", (req, res, next, id) => {
  if(!mongoose.isValidObjectId(id)){
    return next(new AppError("Invalid user ID.", 400))
  }
  next()
})

router.post("/:postId/create", isLoggedInUser, async (req, res, next) => {
  try{
    const { comment, parentCommentId } = req.body
    const { postId } = req.params
    const commentAuthor = req.user._id

    const message = comment?.trim()
    if(!message){
      throw new AppError("Comment cannot be empty.", 400)
    }
    const targetPost = await Posts.findById(postId)
    if(!targetPost){
      throw new AppError("Post not found.", 404)
    }

    let parentComment = null
    let replyTo = null

    //checking if its a reply of top level comment
    if(parentCommentId){
      const target = await Comments.findById(parentCommentId)
      if(!target || target.isDeleted){
        throw new AppError("comment being replied to not found.", 404)
      }
      if(String(target.postId) !== String(postId)){
        throw new AppError("Comment does not belong to this post.", 400)
      }
      parentComment = target.parentComment ? target.parentComment : target._id
      replyTo = target.authorId
    }

    const newComment = await Comments.create({
      message,
      authorId: commentAuthor,
      postId,
      parentComment,
      replyTo
    })
    await Posts.findByIdAndUpdate(postId, { $inc: { commentsCount: 1 }})
    if(parentComment){
      await Comments.findByIdAndUpdate(parentComment, { $inc: { replyCount: 1 }})
    }
    res.status(201).json({
      success: true,
      message: "Comment created.",
      data: newComment
    })
  }
  catch(error){
    next(error)
  }
})


//get comments for a post api
router.get("/:postId/get-comments", isLoggedInUser, async (req, res, next) => {
  try{
    const { postId } = req.params
    const { page, limit, skip } = getPagination(req, 10)
    const userId = String(req.user._id)

    const targetPost = await Posts.findById(postId).select("_id")
    if(!targetPost){
      throw new AppError("Post not found.", 404)
    }

    //paginating, populating and selecting what to show for comments
    const comments = await Comments.find({ postId, parentComment: null })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit + 1)
      .select("message authorId likes isEdited isDeleted replyCount createdAt")
      .populate("authorId", "username displayPicture")
      .lean()

    const { items, hasMore } = buildPage(comments, limit, page)

    const result = items.map(c => ({
      _id: c._id,
      message: c.isDeleted ? "This comment was deleted." : c.message,
      author: c.isDeleted || !c.authorId ? null: {
        _id: c.authorId._id,
        username: c.authorId.username,
        displayPicture: c.authorId.displayPicture
      },
      likesCount: c.likes.length,
      isLiked: c.likes.some(id => String(id) === userId),
      replyCount: c.replyCount,
      isEdited: c.isEdited,
      isDeleted: c.isDeleted,
      createdAt: c.createdAt
    }))
    res.status(200).json({
      success: true,
      message: "Comments retrieved",
      comments: result,
      page,
      hasMore
    })
  }
  catch(error){
    next(error)
  }
})


//get replies on a top level comment api
router.get("/:postId/:parentId/get-replies", isLoggedInUser, async (req, res, next) => {
  try{
    const { postId, parentId } = req.params
    const { page, limit, skip } = getPagination(req, 10)
    const userId = String(req.user._id)

    if(!mongoose.isValidObjectId(parentId)){
      throw new AppError("Invalid comment ID", 400)
    }
    
    const targetPost = await Posts.findById(postId).select("_id")
    if(!targetPost){
      throw new AppError("Post not found.", 404)
    }

    const parent = await Comments.findOne({ _id: parentId, postId, parentComment: null }).select("_id")
    if(!parent){
      throw new AppError("Parent comment not found.", 404)
    }

    const replies = await Comments.find({ postId, parentComment: parentId })
      .sort({ createdAt: 1, _id: 1})
      .skip(skip)
      .limit(limit + 1)
      .select("message authorId likes isEdited isDeleted createdAt replyTo")
      .populate("authorId", "username displayPicture")
      .populate("replyTo", "username")
      .lean()
    
    const { items, hasMore } = buildPage(replies, limit, page)

    const result = items.map(r => ({
      _id: r._id,
      message: r.isDeleted ? "This reply was deleted." : r.message,
      author: r.isDeleted || !r.authorId ? null : {
        _id: r.authorId._id,
        username: r.authorId.username,
        displayPicture: r.authorId.displayPicture
      },
      likesCount: r.likes.length,
      isLiked: r.likes.some(id => String(id) === userId),
      isDeleted: r.isDeleted,
      isEdited: r.isEdited,
      replyTo: r.isDeleted || !r.replyTo ? null : {
        _id: r.replyTo._id,
        username: r.replyTo.username
      },
      createdAt: r.createdAt
    }))
      
    res.status(200).json({
      success: true,
      message: "Replies retrieved",
      replies: result,
      page,
      hasMore
    })
  }
  catch(error){
    next(error)
  }
})


//delete a comment/reply api
router.delete("/:postId/delete/:commentId", isLoggedInUser, async (req, res, next) => {
  try{
    const { postId, commentId } = req.params
    const userId = req.user._id
    
    if(!mongoose.isValidObjectId(commentId)){
      throw new AppError("Invalid comment ID.", 400)
    }
    const targetPost = await Posts.findById(postId)
    if(!targetPost){
      throw new AppError("Post not found.", 404)
    }
    const isPostAuthor = targetPost.authorId.equals(userId)

    const filter = { _id: commentId, postId, isDeleted: false }
    if(!isPostAuthor){
      filter.authorId = userId
    }
    const targetComment = await Comments.findOneAndUpdate(
      filter,
      { $set: { isDeleted: true }}
    ).select("postId parentComment")

    if(!targetComment){
      throw new AppError("Comment not found or unauthorized.", 404)
    }
    
    await Posts.findByIdAndUpdate( targetComment.postId, { $inc: { commentsCount: -1 }})
    if(targetComment.parentComment){
      await Comments.findByIdAndUpdate( targetComment.parentComment, { $inc: { replyCount: -1 }})
    }
    
    res.status(200).json({
      success: true,
      message: "Comment deleted."
    })
  }
  catch(error){
    next(error)
  }
})


//like / unlike a comment api
router.post("/:postId/like/:commentId", isLoggedInUser, async (req, res, next) => {
  try{
    const { postId, commentId } = req.params
    const userId = req.user._id
    
    if(!mongoose.isValidObjectId(commentId)){
      throw new AppError("Invalid comment ID.", 400)
    }
    const targetPost = await Posts.findById(postId)
    if(!targetPost){
      throw new AppError("Post not found.", 404)
    }

    const comment = await Comments.findOne({ _id: commentId, postId, isDeleted: false }).select("likes")
    if(!comment){
      throw new AppError("Comment not found.", 404)
    }

    const alreadyLiked = comment.likes.some(id => id.equals(userId))
    const update = alreadyLiked 
    ? { $pull: { likes: userId }}
    : { $addToSet: { likes: userId }}

    const updated = await Comments.findByIdAndUpdate(commentId, update, { returnDocument: "after" }).select("likes")

    res.status(200).json({
      success: true,
      message: alreadyLiked ? "Unliked comment." : "Liked comment.",
      likesCount: updated.likes.length,
      isLiked: !alreadyLiked
    })
  }
  catch(error){
    next(error)
  }
})


//edit comments api
router.patch("/:postId/edit/:commentId", isLoggedInUser, async (req, res, next) => {
  try{
    const { postId, commentId } = req.params
    const { message } = req.body
    const userId = req.user._id

    if(!mongoose.isValidObjectId(commentId)){
      throw new AppError("Invalid comment ID.", 400)
    }
    if(!message?.trim()){
      throw new AppError("Comment cannot be empty.", 400)
    }
    const targetPost = await Posts.findById(postId)
    if(!targetPost){
      throw new AppError("Post not found.", 404)
    }

    const updatedComment = await Comments.findOneAndUpdate(
      { _id: commentId, postId, authorId: userId, isDeleted: false },
      { $set: { message, isEdited: true }},
      { returnDocument: "after", runValidators: true }
    ).select("message isEdited updatedAt")

    if(!updatedComment){
      throw new AppError("Comment not found or unauthorized.", 404)
    }
    res.status(200).json({
      success: true, 
      message: "Comment updated",
      data: updatedComment
    })
  }
  catch(error){
    next(error)
  }
})


module.exports = {
  commentRouter: router
}