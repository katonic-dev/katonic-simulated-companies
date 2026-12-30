"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_meter_read_exception_review.py",
    "tests/test_workflow_steps_reliability_return_preparation.py",
    "tests/test_workflow_steps_work_order_enrichment.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_does_not_deny_the_change_a_member_of_staff_makes",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_built_so_far_holds_a_change_that_waits",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send",
        "test_the_page_and_the_workflow_say_what_an_approved_send_leaves_behind",
        "test_the_page_for_a_cluster_is_the_one_its_script_writes",
        "test_the_page_for_a_cluster_names_every_draft_of_the_operator"
    ],
    "tests/test_scenarios_page.py": [
        "test_every_case_of_a_built_area_is_on_the_page"
    ],
    "tests/test_tariff_documents.py": [
        "test_a_pdf_of_all_fourteen_sections_stands_beside_the_markdown_files",
        "test_every_section_is_in_its_document_word_for_word_as_the_customer_system_serves_it",
        "test_the_folder_has_a_readme_that_is_what_the_script_writes",
        "test_the_markdown_file_is_what_the_data_gives",
        "test_there_is_one_file_for_each_of_the_fourteen_sections_and_no_other",
        "test_what_is_kept_on_purpose_is_in_the_documents_as_the_data_has_it"
    ],
    "tests/test_workflow_steps_asset_condition_review.py": [
        "test_acr_a_message_without_one_round_id_stops_first",
        "test_acr_a_read_whose_measures_do_not_match_the_round_stops",
        "test_acr_a_round_that_arrives_by_the_event_is_reviewed",
        "test_acr_a_rule_that_comes_first_names_the_rule_set_aside",
        "test_acr_a_run_passes_the_checks_of_its_test",
        "test_acr_an_index_that_cannot_be_told_is_never_given_and_the_earlier_word_is_never_taken",
        "test_acr_another_round_than_the_one_asked_for_stops",
        "test_acr_each_customer_has_a_row_of_its_own_right_after_its_asset",
        "test_acr_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_acr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_acr_the_same_id_in_the_message_and_the_form_is_one_id",
        "test_acr_the_save_holds_one_row_for_each_asset_with_the_customers_carried_in_their_rows"
    ],
    "tests/test_workflow_steps_capital_project_status_report.py": [
        "test_cp_a_message_without_one_project_id_stops_first",
        "test_cp_a_read_that_lacks_a_milestone_stops",
        "test_cp_a_run_passes_the_checks_of_its_test",
        "test_cp_another_project_than_the_one_asked_for_stops",
        "test_cp_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_cp_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_cp_the_figures_come_from_the_system",
        "test_cp_the_first_step_reads_the_id_in_every_shape",
        "test_cp_the_save_holds_one_row_for_each_milestone_then_the_spend"
    ],
    "tests/test_workflow_steps_contractor_permit_to_work_check.py": [
        "test_pw_a_card_that_expires_on_the_planned_start_is_in_date",
        "test_pw_a_message_without_one_request_id_stops_first",
        "test_pw_a_read_that_lacks_a_check_stops",
        "test_pw_a_run_passes_the_checks_of_its_test",
        "test_pw_another_request_than_the_one_asked_for_stops",
        "test_pw_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_pw_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_pw_the_first_step_reads_the_id_in_every_shape",
        "test_pw_the_save_holds_one_row_for_each_check_in_order"
    ],
    "tests/test_workflow_steps_customer_outage_notification.py": [
        "test_con_a_fault_at_one_premises_drafts_no_notice",
        "test_con_a_message_without_one_outage_id_stops_first",
        "test_con_a_missed_term_still_drafts_every_notice_and_moves_no_work",
        "test_con_a_read_that_cannot_be_written_from_stops_before_the_save",
        "test_con_a_run_passes_the_checks_of_its_test",
        "test_con_an_outage_that_arrives_by_the_event_saves_a_draft_with_no_notice",
        "test_con_code_step_2_as_pasted_stops_on_a_restored_outage",
        "test_con_each_life_support_customer_has_a_row_and_a_call_of_its_own",
        "test_con_no_reply_and_no_version_when_the_saved_draft_is_not_the_one_built",
        "test_con_no_row_stops_before_the_save_with_the_system_sentence",
        "test_con_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_con_the_same_id_in_the_message_and_the_form_is_one_id",
        "test_con_the_save_holds_the_system_rows_and_texts_in_its_order",
        "test_con_the_version_step_gives_this_run_version_and_the_send_records_it"
    ],
    "tests/test_workflow_steps_disconnection_review.py": [
        "test_dr_a_message_without_one_proposal_id_stops_first",
        "test_dr_a_read_that_lacks_a_rule_stops",
        "test_dr_a_run_passes_the_checks_of_its_test",
        "test_dr_another_proposal_than_the_one_asked_for_stops",
        "test_dr_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_dr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_dr_the_first_step_reads_the_id_in_every_shape",
        "test_dr_the_save_holds_one_row_for_each_rule_in_order"
    ],
    "tests/test_workflow_steps_high_bill_explanation.py": [
        "test_hbe_a_bill_that_arrives_by_the_event_is_explained",
        "test_hbe_a_change_of_rate_is_explained_with_the_systems_split_and_no_estimate",
        "test_hbe_a_message_without_one_bill_id_stops_first",
        "test_hbe_a_run_passes_the_checks_of_its_test",
        "test_hbe_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_hbe_an_answer_handed_on_as_a_dict_that_holds_the_text_is_read",
        "test_hbe_an_answer_the_code_cannot_see_is_wrong_passes_and_the_letter_lacks_the_sections_words",
        "test_hbe_another_bill_than_the_one_asked_for_stops",
        "test_hbe_another_section_than_the_bills_stops_before_the_model",
        "test_hbe_continuous_flow_asks_the_customer_to_check_and_gives_the_sections_words",
        "test_hbe_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_hbe_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_hbe_the_question_holds_the_bill_and_its_section_and_nothing_else",
        "test_hbe_the_same_id_in_the_message_and_the_form_is_one_id",
        "test_hbe_the_save_holds_a_row_for_the_total_and_one_for_each_point_and_the_letter",
        "test_hbe_two_reads_that_disagree_are_both_shown_and_neither_is_chosen"
    ],
    "tests/test_workflow_steps_leak_and_loss_review.py": [
        "test_ll_a_message_without_one_month_stops_first",
        "test_ll_a_read_that_lacks_a_district_stops",
        "test_ll_a_run_passes_the_checks_of_its_test",
        "test_ll_another_month_than_the_one_asked_for_stops",
        "test_ll_no_loss_is_given_where_the_system_works_out_none",
        "test_ll_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_ll_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_ll_the_first_step_reads_the_month_in_every_shape",
        "test_ll_the_save_holds_one_row_for_each_district_in_order"
    ],
    "tests/test_workflow_steps_new_connection_application_check.py": [
        "test_nc_a_message_without_one_application_id_stops_first",
        "test_nc_a_premises_already_connected_names_the_usage_point_and_chooses_neither",
        "test_nc_a_read_that_lacks_an_item_of_the_checklist_stops",
        "test_nc_a_run_passes_the_checks_of_its_test",
        "test_nc_a_usage_point_registered_for_life_support_has_a_row_of_its_own_after_cl_6",
        "test_nc_an_application_that_arrives_by_the_event_is_checked",
        "test_nc_another_application_than_the_one_asked_for_stops",
        "test_nc_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_nc_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_nc_the_headroom_is_the_systems_and_no_other_application_is_taken_off_it",
        "test_nc_the_same_id_in_the_message_and_the_form_is_one_id",
        "test_nc_the_save_holds_one_row_for_each_item_in_order"
    ],
    "tests/test_workflow_steps_outage_triage.py": [
        "test_ot_a_call_and_a_meter_that_disagree_are_both_stated_and_neither_is_chosen",
        "test_ot_a_message_without_one_outage_id_stops_first",
        "test_ot_a_run_passes_the_checks_of_its_test",
        "test_ot_a_single_premises_names_no_likely_device_and_no_customer_off_supply",
        "test_ot_a_water_outage_names_the_priority_customer_and_does_not_look_for_device_events",
        "test_ot_an_outage_that_arrives_by_the_event_reads_as_a_single_premises",
        "test_ot_an_outage_with_no_call_stops_before_the_save",
        "test_ot_another_outage_than_the_one_asked_for_stops",
        "test_ot_every_life_support_customer_has_a_row_of_its_own_with_its_calls",
        "test_ot_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_ot_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_ot_the_same_id_in_the_message_and_the_form_is_one_id",
        "test_ot_the_transformers_not_counted_are_never_added_to_the_count"
    ],
    "tests/test_workflow_steps_payment_arrangement_assessment.py": [
        "test_paa_a_balance_below_the_limit_has_no_options_and_needs_no_arrangement",
        "test_paa_a_message_without_one_request_id_stops_first",
        "test_paa_a_note_and_the_register_that_disagree_are_both_shown_and_neither_is_chosen",
        "test_paa_a_read_with_a_standing_outside_the_marks_stops",
        "test_paa_a_request_that_arrives_by_the_event_is_assessed",
        "test_paa_a_run_passes_the_checks_of_its_test",
        "test_paa_another_request_than_the_one_asked_for_stops",
        "test_paa_each_life_support_usage_point_has_a_row_of_its_own",
        "test_paa_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_paa_the_broken_arrangements_row_names_each_arrangement_and_each_bill_missed",
        "test_paa_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_paa_the_same_id_in_the_message_and_the_form_is_one_id",
        "test_paa_the_save_holds_one_row_for_each_rule_and_the_options_one_on_each_line"
    ],
    "tests/test_workflow_steps_post_outage_review.py": [
        "test_por_a_gap_with_no_time_is_a_row_with_a_hyphen",
        "test_por_a_message_without_one_outage_id_stops_first",
        "test_por_a_read_that_lacks_a_part_or_a_section_of_the_format_stops",
        "test_por_a_run_passes_the_checks_of_its_test",
        "test_por_a_second_run_saves_the_next_version_and_says_so",
        "test_por_a_water_outage_names_its_main_and_zone",
        "test_por_an_outage_that_is_not_restored_stops_before_the_save_with_the_systems_words",
        "test_por_an_outage_the_system_does_not_hold_ends_at_the_read",
        "test_por_another_outage_than_the_one_asked_for_stops",
        "test_por_counts_that_disagree_are_a_row_marked_disagree_and_neither_is_chosen",
        "test_por_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_por_one_row_for_each_timed_event_in_the_systems_order_with_its_mark",
        "test_por_the_call_within_the_rule_is_recorded_and_the_late_one_is_a_gap_with_the_systems_sentence",
        "test_por_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_por_the_other_restored_outages_are_reviewed_too",
        "test_por_the_review_holds_the_eight_sections_in_order_and_the_crews_cause_word_for_word",
        "test_por_the_same_id_in_the_message_and_the_form_is_one_id",
        "test_por_where_the_records_name_no_cause_the_review_names_none"
    ],
    "tests/test_workflow_steps_smart_meter_rollout_exception_review.py": [
        "test_sm_a_message_without_one_batch_id_stops_first",
        "test_sm_a_read_that_lacks_an_installation_stops",
        "test_sm_a_run_passes_the_checks_of_its_test",
        "test_sm_another_batch_than_the_one_asked_for_stops",
        "test_sm_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_sm_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_sm_the_first_step_reads_the_id_in_every_shape",
        "test_sm_the_save_holds_one_row_for_each_failed_installation_by_cause"
    ],
    "tests/test_workflow_steps_switching_plan_review.py": [
        "test_spr_a_count_that_disagrees_shows_both_figures_and_chooses_neither",
        "test_spr_a_message_without_one_plan_id_stops_first",
        "test_spr_a_plan_that_arrives_by_the_event_goes_back_to_the_planner_on_sr_7",
        "test_spr_a_plan_the_rules_do_not_cover_judges_nothing",
        "test_spr_a_read_that_cannot_be_written_from_stops_before_the_save",
        "test_spr_a_run_passes_the_checks_of_its_test",
        "test_spr_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_spr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_spr_the_late_earth_names_its_steps_and_the_life_support_customer_is_named",
        "test_spr_the_model_count_is_never_added_to",
        "test_spr_the_same_id_in_the_message_and_the_form_is_one_id",
        "test_spr_the_save_holds_one_row_for_each_rule_with_the_system_standing_and_sentence"
    ],
    "tests/test_workflow_steps_vegetation_work_prioritisation.py": [
        "test_vg_a_fault_before_the_24_months_is_named_and_lifts_nothing",
        "test_vg_a_message_without_one_patrol_id_stops_first",
        "test_vg_a_read_whose_ranks_do_not_agree_stops",
        "test_vg_a_run_passes_the_checks_of_its_test",
        "test_vg_another_patrol_than_the_one_asked_for_stops",
        "test_vg_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_vg_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_vg_the_first_step_reads_the_id_in_every_shape",
        "test_vg_the_save_holds_one_row_for_each_span_in_the_cutting_order"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
