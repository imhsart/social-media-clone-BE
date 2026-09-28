const mongoose = require("mongoose")

const commentSchema = new mongoose.Schema({
  message: {
    type: String,
    trim: true,
    required: [true, "Comment cannot be empty."],
    maxLength: [200, "Comment must be at most 200 characters in length."]
  },
  authorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: [true, "AuthorId must be present for a comment."],
    immutable: true
  },
  postId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "post",
    required: [true, "PostId must be present for a comment."],
    immutable: true
  },
  parentComment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "comment",
    default: null
  },
  replyTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    default: null
  },
  likes: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user"
    }
  ],
  replyCount: {
    type: Number,
    default: 0
  },
  isEdited: {
    type: Boolean,
    default: false
  },
  isDeleted: {
    type: Boolean,
    default: false
  }
}, {timestamps: true})

commentSchema.index({ postId: 1, parentComment: 1, createdAt: -1 })

const Comments = mongoose.model("comment", commentSchema)

module.exports = {
  Comments
}