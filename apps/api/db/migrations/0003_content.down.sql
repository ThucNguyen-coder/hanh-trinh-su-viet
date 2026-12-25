DROP PROCEDURE
  dbo.usp_Content_RequireEditable,
  dbo.usp_Content_SetSources,
  dbo.usp_Content_ListChapters,
  dbo.usp_Content_GetChapter,
  dbo.usp_Content_CreateChapter,
  dbo.usp_Content_UpdateChapter,
  dbo.usp_Content_SetStartScene,
  dbo.usp_Content_SetChapterOrder,
  dbo.usp_Content_SetVisibility,
  dbo.usp_Content_SaveScene,
  dbo.usp_Content_SetSceneOrder,
  dbo.usp_Content_DeleteScene,
  dbo.usp_Content_SaveDialogues,
  dbo.usp_Content_SaveChoicePoint,
  dbo.usp_Content_SaveEnding,
  dbo.usp_Content_ListSources,
  dbo.usp_Content_SaveSource,
  dbo.usp_Content_DeleteSource,
  dbo.usp_Content_ListNeedsCheck,
  dbo.usp_Content_ListAssets,
  dbo.usp_Content_RegisterAsset,
  dbo.usp_Content_CheckChapter,
  dbo.usp_Content_Publish,
  dbo.usp_Content_Unpublish
;
DROP FUNCTION dbo.fn_ChapterIssues, dbo.fn_ContentLabels;
GO
