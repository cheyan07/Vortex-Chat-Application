import Conversation from "../models/conversationModel.js";

export const isConversationMember = (conversation, userId) =>
  Boolean(
    conversation?.participants?.some((p) => p.toString() === userId.toString()),
  );

export const resolveExistingDirectConversation = async (userIdA, userIdB) => {
  const directKey = Conversation.getDirectKey(userIdA, userIdB);
  let conversation = await Conversation.findOne({ directKey });
  if (!conversation) {
    conversation = await Conversation.findOne({
      type: "DIRECT",
      participants: { $all: [userIdA, userIdB], $size: 2 },
    });
    if (conversation && !conversation.directKey) {
      await Conversation.updateOne(
        { _id: conversation._id, directKey: { $exists: false } },
        { $set: { directKey } },
      );
      conversation.directKey = directKey;
    }
  }
  return conversation;
};

export const getOrCreateDirectConversation = async (senderId, receiverId) => {
  let conversation = await resolveExistingDirectConversation(
    senderId,
    receiverId,
  );
  if (conversation) return conversation;

  const directKey = Conversation.getDirectKey(senderId, receiverId);
  try {
    conversation = await Conversation.create({
      type: "DIRECT",
      directKey,
      participants: [senderId, receiverId],
      participantsMeta: [
        { user: senderId, role: "GROUP_MEMBER" },
        { user: receiverId, role: "GROUP_MEMBER" },
      ],
    });
  } catch (createErr) {
    if (createErr?.code === 11000) {
      conversation = await Conversation.findOne({ directKey });
    } else {
      throw createErr;
    }
  }
  return conversation;
};

/**
 * Conditional monotonic update ensuring an older concurrent message never overwrites
 * a newer Conversation.lastMessage reference.
 */
export const updateConversationLastMessage = async (
  conversationId,
  messageDoc,
  session = null,
) => {
  if (!conversationId || !messageDoc?._id || !messageDoc?.createdAt) {
    return null;
  }

  const options = session ? { session } : {};
  return Conversation.updateOne(
    {
      _id: conversationId,
      $or: [
        { lastMessage: { $exists: false } },
        { lastMessage: null },
        { lastMessageCreatedAt: { $exists: false } },
        { lastMessageCreatedAt: null },
        { lastMessageCreatedAt: { $lt: messageDoc.createdAt } },
        {
          lastMessageCreatedAt: messageDoc.createdAt,
          lastMessage: { $lt: messageDoc._id },
        },
      ],
    },
    {
      $set: {
        lastMessage: messageDoc._id,
        lastMessageCreatedAt: messageDoc.createdAt,
      },
    },
    options,
  );
};

export const repairConversationLastMessage = async (messageDoc) => {
  if (!messageDoc?.conversationId) return;
  await updateConversationLastMessage(messageDoc.conversationId, messageDoc);
};
